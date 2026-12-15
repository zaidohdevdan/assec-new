#!/bin/bash
# setup-wave3-wave4.sh — Configuração única pós-deploy das Ondas 3 e 4 na VPS.
# Uso:
#   ./scripts/setup-wave3-wave4.sh --dry-run   # Apenas simula e verifica o estado atual
#   ./scripts/setup-wave3-wave4.sh             # Aplica permissões, chaves no .env, migração e VACUUM

set -euo pipefail

DRY_RUN=false
for arg in "$@"; do
    case "$arg" in
        --dry-run)
            DRY_RUN=true
            ;;
        -h|--help)
            echo "Uso: $0 [--dry-run]"
            exit 0
            ;;
        *)
            echo "❌ Argumento desconhecido: $arg"
            echo "Uso: $0 [--dry-run]"
            exit 1
            ;;
    esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
if [ ! -f "${APP_DIR}/.env" ] && [ -f "/home/deploy/assecce/.env" ]; then
    APP_DIR="/home/deploy/assecce"
fi

ENV_FILE="${APP_DIR}/.env"

if [ ! -f "$ENV_FILE" ]; then
    echo "❌ Arquivo .env não encontrado em ${ENV_FILE}"
    exit 1
fi

cd "$APP_DIR"

echo "🔍 Verificando containers ativos em ${APP_DIR}..."
for service in assec-postgres-prod assec-backend-prod assec-nginx-prod; do
    if ! docker ps --format '{{.Names}}' | grep -q "^${service}$"; then
        echo "❌ Container ${service} não está em execução! Aguarde o deploy do GitHub Actions terminar."
        exit 1
    fi
done

echo "✅ Containers ativos."

# ============================================
# 1. PERMISSÃO NO VOLUME DE UPLOADS (ONDA 3)
# ============================================
echo "📁 [1/4] Verificando permissão do volume /app/uploads (UID 1001:1001)..."
if [ "$DRY_RUN" = "true" ]; then
    echo "ℹ️ [dry-run] Executaria: docker exec -u root assec-backend-prod chown -R 1001:1001 /app/uploads e chmod 755/644 nas pastas públicas"
else
    docker exec -u root assec-backend-prod sh -c '
      mkdir -p /app/uploads &&
      chown -R 1001:1001 /app/uploads &&
      chmod 755 /app/uploads &&
      for d in notices benefits avatars photos; do
        if [ -d "/app/uploads/$d" ]; then
          find "/app/uploads/$d" -type d -exec chmod 755 {} + &&
          find "/app/uploads/$d" -type f -exec chmod 644 {} +;
        fi;
      done
    '
    echo "✅ Permissão de escrita (backend) e leitura pública (Nginx) garantidas em /app/uploads."
fi

# ============================================
# 2. CHAVES VAPID + 2FA NO .env (ONDA 4)
# ============================================
echo "🔐 [2/4] Verificando variáveis VAPID e 2FA em ${ENV_FILE}..."

get_env_val() {
    local key="$1"
    local line
    line=$(grep -E "^${key}=" "$ENV_FILE" | tail -n 1 || true)
    line="${line#${key}=}"
    line="${line%$'\r'}"
    echo "$line"
}

append_or_set_env_var() {
    local key="$1"
    local value="$2"

    # Garante quebra de linha no fim do arquivo antes de acrescentar
    if [ -s "$ENV_FILE" ] && [ -n "$(tail -c 1 "$ENV_FILE" || true)" ]; then
        printf '\n' >> "$ENV_FILE"
    fi

    if grep -qE "^${key}=" "$ENV_FILE"; then
        local tmp_file
        tmp_file="$(mktemp)"
        awk -v k="$key" -v v="$value" '
            BEGIN { replaced = 0 }
            $0 ~ "^" k "=" && !replaced { print k "=" v; replaced = 1; next }
            { print }
        ' "$ENV_FILE" > "$tmp_file"
        mv "$tmp_file" "$ENV_FILE"
    else
        printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
    fi
}

VAPID_PUB="$(get_env_val "VAPID_PUBLIC_KEY")"
VAPID_PRIV="$(get_env_val "VAPID_PRIVATE_KEY")"
VAPID_SUB="$(get_env_val "VAPID_SUBJECT")"
TWO_FA_KEY="$(get_env_val "TWO_FACTOR_ENCRYPTION_KEY")"

ENV_CHANGED=false

if [ -z "$VAPID_PUB" ] || [ -z "$VAPID_PRIV" ]; then
    if [ "$DRY_RUN" = "true" ]; then
        echo "ℹ️ [dry-run] Geraria e gravaria VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY no .env"
    else
        VAPID_PAIR=$(docker exec assec-backend-prod node -e "import('web-push').then(m => { const k = (m.default || m).generateVAPIDKeys(); process.stdout.write(k.publicKey + ' ' + k.privateKey); })")
        NEW_VAPID_PUB="${VAPID_PAIR%% *}"
        NEW_VAPID_PRIV="${VAPID_PAIR#* }"
        if [ -z "$NEW_VAPID_PUB" ] || [ -z "$NEW_VAPID_PRIV" ] || [ "$NEW_VAPID_PUB" = "$NEW_VAPID_PRIV" ]; then
            echo "❌ Falha ao gerar par de chaves VAPID."
            exit 1
        fi
        append_or_set_env_var "VAPID_PUBLIC_KEY" "$NEW_VAPID_PUB"
        append_or_set_env_var "VAPID_PRIVATE_KEY" "$NEW_VAPID_PRIV"
        ENV_CHANGED=true
        echo "✅ VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY configuradas."
    fi
else
    echo "ℹ️ VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY já configuradas — mantidas."
fi

if [ -z "$VAPID_SUB" ]; then
    if [ "$DRY_RUN" = "true" ]; then
        echo "ℹ️ [dry-run] Gravaria VAPID_SUBJECT=mailto:contato@assecce.com.br no .env"
    else
        append_or_set_env_var "VAPID_SUBJECT" "mailto:contato@assecce.com.br"
        ENV_CHANGED=true
        echo "✅ VAPID_SUBJECT configurado."
    fi
else
    echo "ℹ️ VAPID_SUBJECT já configurado — mantido."
fi

if [ -z "$TWO_FA_KEY" ]; then
    if [ "$DRY_RUN" = "true" ]; then
        echo "ℹ️ [dry-run] Geraria e gravaria TWO_FACTOR_ENCRYPTION_KEY (64 hex chars) no .env"
    else
        NEW_2FA_KEY=$(openssl rand -hex 32 2>/dev/null || docker exec assec-backend-prod node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")
        if [ -z "$NEW_2FA_KEY" ]; then
            echo "❌ Falha ao gerar TWO_FACTOR_ENCRYPTION_KEY."
            exit 1
        fi
        append_or_set_env_var "TWO_FACTOR_ENCRYPTION_KEY" "$NEW_2FA_KEY"
        ENV_CHANGED=true
        echo "✅ TWO_FACTOR_ENCRYPTION_KEY configurada."
    fi
else
    echo "ℹ️ TWO_FACTOR_ENCRYPTION_KEY já configurada — mantida."
fi

if [ "$ENV_CHANGED" = "true" ]; then
    chmod 600 "$ENV_FILE"
    bash -n "$ENV_FILE"
    echo "🔄 Recriando container assec-backend-prod para aplicar novas variáveis..."
    docker compose up -d --no-deps --force-recreate backend

    echo "⏳ Aguardando backend ficar saudável..."
    for i in $(seq 1 20); do
        if docker exec assec-backend-prod node -e "require('http').get('http://localhost:3001/notices', (r) => process.exit(r.statusCode === 200 ? 0 : 1))" 2>/dev/null; then
            echo "✅ Backend respondendo normalmente."
            break
        fi
        if [ "$i" -eq 20 ]; then
            echo "❌ Timeout aguardando assec-backend-prod reiniciar. Últimos logs:"
            docker logs --tail 30 assec-backend-prod || true
            exit 1
        fi
        sleep 2
    done
fi

# ============================================
# 3. MIGRAÇÃO DAS IMAGENS BASE64 PARA O DISCO
# ============================================
echo "🖼️ [3/4] Executando simulação da migração de imagens (--dry-run)..."
docker exec assec-backend-prod node dist/src/storage/migrate-base64-images.js --dry-run

if [ "$DRY_RUN" = "true" ]; then
    echo "ℹ️ [dry-run] Migração definitiva e VACUUM pulados."
    echo "✅ Simulação concluída sem alterações!"
    exit 0
fi

echo "🖼️ Aplicando migração definitiva das imagens Base64 para /app/uploads..."
docker exec assec-backend-prod node dist/src/storage/migrate-base64-images.js

echo "🧹 Executando VACUUM (ANALYZE) no PostgreSQL para recuperar espaço..."
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
docker exec assec-postgres-prod psql -U "$DB_USER" -d "$DB_NAME" -c "VACUUM (ANALYZE);"

# ============================================
# 4. SMOKE CHECK EXTERNO
# ============================================
echo "🌐 [4/4] Verificando endpoints públicos..."
for path in "/health" "/api/notices" "/api/benefits"; do
    code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 "https://assecce.com.br${path}" || echo "000")
    if [ "$code" != "200" ]; then
        echo "❌ Falha em https://assecce.com.br${path} (HTTP ${code})"
        exit 1
    fi
    echo "✅ https://assecce.com.br${path} -> HTTP 200"
done

echo ""
echo "🎉 Configuração das Ondas 3 e 4 concluída com sucesso!"
