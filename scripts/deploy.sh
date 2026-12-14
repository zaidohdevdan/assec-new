#!/bin/bash
# deploy.sh - Script de deploy automatizado para o site assecce.com.br
# Suporta:
#   ./scripts/deploy.sh          -> build local seletivo via Git diff
#   ./scripts/deploy.sh --force  -> rebuild local completo (frontend + backend + nginx)
#   ./scripts/deploy.sh --pull   -> baixa imagens pré-buildadas do GHCR (ideal para CI/CD em VPS 1 vCPU)

set -euo pipefail

FORCE_BUILD=false
PULL_IMAGES=false

for arg in "$@"; do
    case "$arg" in
        --force)
            FORCE_BUILD=true
            ;;
        --pull)
            PULL_IMAGES=true
            ;;
    esac
done

# Carrega variáveis do .env
set -a
source /home/deploy/assecce/.env
set +a

cd /home/deploy/assecce || exit 1

echo "🚀 Iniciando deploy..."

# ============================================
# BACKUP DO BANCO
# ============================================
echo "💾 Backup do banco ${DB_NAME}..."
mkdir -p /home/deploy/backups
docker exec assec-postgres-prod pg_dump -U "${DB_USER}" "${DB_NAME}" | gzip -9 > "/home/deploy/backups/assec_$(date +%Y%m%d_%H%M).sql.gz"
find /home/deploy/backups -name "assec_*.sql.gz" -mtime +2 -delete

# ============================================
# ATUALIZAR CÓDIGO E DETECTAR SERVIÇOS ALTERADOS
# ============================================
BUILD_FRONTEND=false
BUILD_BACKEND=false
RELOAD_NGINX=false

if [ -d .git ]; then
    echo "📥 Atualizando código do Git..."
    git fetch origin main
    BEFORE=$(git rev-parse HEAD)
    git reset --hard origin/main
    AFTER=$(git rev-parse HEAD)

    if [ "$BEFORE" = "$AFTER" ] && [ "$FORCE_BUILD" = "false" ] && [ "$PULL_IMAGES" = "false" ]; then
        echo "⚠️ Nenhuma alteração no Git. Saindo... (use --force para rebuildar ou --pull para baixar do GHCR)"
        exit 0
    fi

    if [ "$BEFORE" != "$AFTER" ]; then
        echo "✅ Código atualizado: ${BEFORE:0:7} → ${AFTER:0:7}"
    fi

    if [ "$FORCE_BUILD" = "true" ]; then
        echo "⚙️ Modo --force ativado: atualizando frontend, backend e nginx."
        BUILD_FRONTEND=true
        BUILD_BACKEND=true
        RELOAD_NGINX=true
    elif [ "$PULL_IMAGES" = "true" ]; then
        BUILD_FRONTEND=true
        BUILD_BACKEND=true
        if [ "$BEFORE" != "$AFTER" ] && git diff --name-only "$BEFORE" "$AFTER" | grep -qE '^nginx/'; then
            RELOAD_NGINX=true
        fi
    else
        CHANGED_FILES=$(git diff --name-only "$BEFORE" "$AFTER")
        if echo "$CHANGED_FILES" | grep -qE '^(app/web/|docker-compose\.yml$)'; then
            BUILD_FRONTEND=true
        fi
        if echo "$CHANGED_FILES" | grep -qE '^(backend/|docker-compose\.yml$)'; then
            BUILD_BACKEND=true
        fi
        if echo "$CHANGED_FILES" | grep -qE '^nginx/'; then
            RELOAD_NGINX=true
        fi
    fi
else
    echo "ℹ️ Diretório não é um repositório Git. Pulando atualização via Git..."
    BUILD_FRONTEND=true
    BUILD_BACKEND=true
fi

# ============================================
# PULL DO GHCR OU BUILD LOCAL SEQUENCIAL
# ============================================
if [ "$PULL_IMAGES" = "true" ]; then
    echo "📦 Baixando imagens pré-buildadas do GHCR..."
    docker compose pull frontend backend

    echo "🗄️ Aplicando migrations pendentes do Prisma (idempotente)..."
    docker compose run --rm --no-deps backend npx prisma migrate deploy

    echo "🔄 Atualizando container do frontend..."
    docker compose up -d --no-deps frontend

    echo "🔄 Atualizando container do backend..."
    docker compose up -d --no-deps backend
else
    if [ "$BUILD_FRONTEND" = "true" ]; then
        echo "🐳 [1/2] Fazendo build do frontend..."
        docker compose build --no-cache frontend
        echo "🔄 Atualizando container do frontend..."
        docker compose up -d --no-deps frontend
    else
        echo "⏭️ Frontend sem alterações — build pulado."
    fi

    if [ "$BUILD_BACKEND" = "true" ]; then
        echo "🐳 [2/2] Fazendo build do backend..."
        docker compose build --no-cache backend
        echo "🗄️ Aplicando migrations pendentes do Prisma..."
        docker compose run --rm --no-deps backend npx prisma migrate deploy
        echo "🔄 Atualizando container do backend..."
        docker compose up -d --no-deps backend
    else
        echo "⏭️ Backend sem alterações — build pulado."
    fi
fi

if [ "$RELOAD_NGINX" = "true" ]; then
    echo "🔄 Recriando Nginx devido a alterações em nginx/..."
    docker compose up -d --no-deps --force-recreate nginx
fi

echo "🚀 Garantindo todos os serviços ativos..."
docker compose up -d --no-build

# ============================================
# HEALTH CHECK
# ============================================
echo "⏳ Aguardando serviços iniciarem..."
sleep 15

SERVICES=("assec-postgres-prod" "assec-backend-prod" "assec-frontend-prod" "assec-nginx-prod")
for service in "${SERVICES[@]}"; do
    if ! docker ps --format '{{.Names}}' | grep -q "^${service}$"; then
        echo "❌ Container $service não está rodando!"
        exit 1
    fi
done

check_endpoint() {
    local label="$1"
    local url="$2"
    local attempts=10
    local code="000"

    for i in $(seq 1 "$attempts"); do
        code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 "$url" || echo "000")
        if [ "$code" = "200" ]; then
            echo "✅ ${label} (${url}) -> HTTP 200"
            return 0
        fi
        echo "⏳ [${i}/${attempts}] ${label} retornou HTTP ${code}; aguardando 3s..."
        sleep 3
    done

    echo "❌ Smoke test falhou em ${label} (${url}) — último HTTP ${code}"
    echo "📋 Logs recentes do backend:"
    docker logs --tail 40 assec-backend-prod || true
    echo "📋 Logs recentes do frontend:"
    docker logs --tail 40 assec-frontend-prod || true
    exit 1
}

check_endpoint "Nginx /health" "https://assecce.com.br/health"
check_endpoint "Frontend SSR (/)" "https://assecce.com.br/"
check_endpoint "Backend + DB (/api/benefits)" "https://assecce.com.br/api/benefits"
check_endpoint "Backend + DB (/api/notices)" "https://assecce.com.br/api/notices"

# ============================================
# LIMPEZA (sem tocar em volumes de dados)
# ============================================
echo "🧹 Limpando containers parados, imagens antigas e cache de build..."
docker container prune -f
docker image prune -f
docker image prune -af --filter "until=24h"
if [ "$PULL_IMAGES" = "false" ]; then
    docker builder prune -af
fi
docker network prune -f

echo "📊 Uso de disco após limpeza:"
df -h /
docker system df

echo "✅ Deploy concluído com sucesso!"
echo "🌐 https://assecce.com.br"
