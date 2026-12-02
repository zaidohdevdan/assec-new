#!/bin/bash
# deploy.sh - Script de deploy automatizado para o site assecce.com.br
# ✅ CORREÇÃO: Lê variáveis do .env em vez de usar valores hardcoded

set -e

FORCE_BUILD=false
for arg in "$@"; do
    if [ "$arg" = "--force" ]; then
        FORCE_BUILD=true
    fi
done

# ✅ CORREÇÃO: Carrega variáveis do .env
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
docker exec assec-postgres-prod pg_dump -U ${DB_USER} ${DB_NAME} | gzip -9 > /home/deploy/backups/assec_$(date +%Y%m%d_%H%M).sql.gz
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

    if [ "$BEFORE" = "$AFTER" ] && [ "$FORCE_BUILD" = "false" ]; then
        echo "⚠️ Nenhuma alteração no Git. Saindo... (use --force para rebuildar mesmo assim)"
        exit 0
    fi

    if [ "$BEFORE" != "$AFTER" ]; then
        echo "✅ Código atualizado: ${BEFORE:0:7} → ${AFTER:0:7}"
    fi

    if [ "$FORCE_BUILD" = "true" ]; then
        echo "⚙️ Modo --force ativado: rebuildando frontend e backend."
        BUILD_FRONTEND=true
        BUILD_BACKEND=true
        RELOAD_NGINX=true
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
# BUILD E DEPLOY SEQUENCIAIS (1 POR VEZ)
# ============================================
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
    echo "🔄 Atualizando container do backend..."
    docker compose up -d --no-deps backend
else
    echo "⏭️ Backend sem alterações — build pulado."
fi

if [ "$RELOAD_NGINX" = "true" ]; then
    echo "🔄 Recriando Nginx devido a alterações em nginx/..."
    docker compose up -d --no-deps --force-recreate nginx
fi

echo "🚀 Garantindo todos os serviços ativos..."
docker compose up -d

# ============================================
# HEALTH CHECK
# ============================================
echo "⏳ Aguardando serviços iniciarem..."
sleep 15

# Verifica se todos os containers estão rodando
SERVICES=("assec-postgres-prod" "assec-backend-prod" "assec-frontend-prod" "assec-nginx-prod")
for service in "${SERVICES[@]}"; do
    if ! docker ps --format '{{.Names}}' | grep -q "^${service}$"; then
        echo "❌ Container $service não está rodando!"
        exit 1
    fi
done

# Verifica endpoint de health
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" https://assecce.com.br/health || echo "000")
if [ "$HTTP_CODE" != "200" ]; then
    echo "⚠️ Health check retornou HTTP $HTTP_CODE"
    echo "📋 Logs do backend:"
    docker logs --tail 50 assec-backend-prod
    exit 1
fi

# ============================================
# LIMPEZA (sem tocar em volumes de dados)
# ============================================
echo "🧹 Limpando containers parados, imagens antigas e cache de build..."
docker container prune -f
docker image prune -f
docker image prune -af --filter "until=24h"
docker builder prune -af
docker network prune -f

echo "📊 Uso de disco após limpeza:"
df -h /
docker system df

echo "✅ Deploy concluído com sucesso!"
echo "🌐 https://assecce.com.br"