#!/usr/bin/env bash
# Build, migrate, and deploy Tsundoku to a Docker Swarm manager.
#
# Usage (on the manager):
#   ./deploy.sh
#
# Environment overrides:
#   STACK=tsundoku
#   IMAGE_BASE=git.lazarh.work/d3f/tsundoku
#   TAG=latest
#   APP_PORT=3005
#   PUBLIC_URL=http://dev.house.local:3005
#   DB_NODE=dev APP_NODE=dev
set -euo pipefail

cd "$(dirname "$0")"

STACK="${STACK:-tsundoku}"
IMAGE_BASE="${IMAGE_BASE:-git.lazarh.work/d3f/tsundoku}"
TAG="${TAG:-latest}"
APP_PORT="${APP_PORT:-3005}"
PUBLIC_URL="${PUBLIC_URL:-http://dev.house.local:${APP_PORT}}"
DB_NODE="${DB_NODE:-dev}"
APP_NODE="${APP_NODE:-dev}"
DB_USER="${DB_USER:-tsundoku}"
DB_NAME="${DB_NAME:-tsundoku}"

SWARM_STATE="$(docker info --format '{{.Swarm.LocalNodeState}}' 2>/dev/null || echo unknown)"
if [ "$SWARM_STATE" != "active" ] ||
  ! docker info --format '{{.Swarm.ControlAvailable}}' | grep -q true; then
  echo "This node is not a Swarm manager." >&2
  exit 1
fi

ensure_secret() {
  local name="$1" value="$2"
  if docker secret inspect "$name" >/dev/null 2>&1; then
    echo "    secret $name exists"
  else
    printf '%s' "$value" | docker secret create "$name" - >/dev/null
    echo "    created secret $name"
  fi
}

echo "==> ensuring secrets"
ensure_secret tsundoku_db_password "$(openssl rand -hex 24)"
ensure_secret tsundoku_auth_secret "$(openssl rand -base64 32 | tr -d '\n')"

echo "==> building images"
docker build --target runner -t "${IMAGE_BASE}:${TAG}" .
docker build -f Dockerfile.migrate -t "${IMAGE_BASE}:migrate-${TAG}" .

echo "==> pushing images"
docker push "${IMAGE_BASE}:${TAG}"
docker push "${IMAGE_BASE}:migrate-${TAG}"

echo "==> ensuring database is running"
APP_REPLICAS=0 docker stack deploy \
  --with-registry-auth --resolve-image never -c stack.yml "$STACK"

echo "==> applying migrations"
MIGRATE_SVC="${STACK}_migrate_$(date +%s)"
docker service create \
  --name "$MIGRATE_SVC" \
  --detach \
  --network "${STACK}_default" \
  --constraint "node.hostname==${DB_NODE}" \
  --secret tsundoku_db_password \
  --env DB_USER="$DB_USER" \
  --env DB_NAME="$DB_NAME" \
  --env DATABASE_PASSWORD_FILE=/run/secrets/tsundoku_db_password \
  --restart-condition none \
  "${IMAGE_BASE}:migrate-${TAG}" >/dev/null

for _ in $(seq 1 60); do
  state="$(docker service ps "$MIGRATE_SVC" --format '{{.CurrentState}}' | head -1)"
  case "$state" in
    Complete*) break ;;
    Failed* | Rejected*)
      echo "Migration failed: $state" >&2
      docker service logs "$MIGRATE_SVC" >&2 || true
      docker service rm "$MIGRATE_SVC" >/dev/null || true
      exit 1
      ;;
  esac
  sleep 2
done

state="$(docker service ps "$MIGRATE_SVC" --format '{{.CurrentState}}' | head -1)"
if ! echo "$state" | grep -q Complete; then
  echo "Migration did not finish (state: ${state:-unknown})" >&2
  docker service logs "$MIGRATE_SVC" >&2 || true
  docker service rm "$MIGRATE_SVC" >/dev/null || true
  exit 1
fi
docker service logs "$MIGRATE_SVC" 2>&1 | tail -5
docker service rm "$MIGRATE_SVC" >/dev/null

echo "==> deploying application"
APP_IMAGE="${IMAGE_BASE}:${TAG}" \
  APP_REPLICAS=1 \
  APP_PORT="$APP_PORT" \
  PUBLIC_URL="$PUBLIC_URL" \
  DB_NODE="$DB_NODE" \
  APP_NODE="$APP_NODE" \
  DB_USER="$DB_USER" \
  DB_NAME="$DB_NAME" \
  docker stack deploy --with-registry-auth --resolve-image never -c stack.yml "$STACK"

echo "==> waiting for the app to converge"
for _ in $(seq 1 60); do
  replicas="$(docker service ls --filter "name=${STACK}_app" --format '{{.Replicas}}')"
  if [ "$replicas" = "1/1" ]; then
    echo "    app converged: $replicas"
    break
  fi
  sleep 3
done

echo "==> smoke test"
code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${APP_PORT}/sign-in" || true)"
if [ "$code" != "200" ]; then
  echo "Smoke test failed: HTTP ${code:-000}" >&2
  docker service ps "${STACK}_app" --no-trunc >&2 || true
  docker service logs --tail 80 "${STACK}_app" >&2 || true
  exit 1
fi

echo "OK: http://127.0.0.1:${APP_PORT}/sign-in -> 200"
echo "Public URL: ${PUBLIC_URL}"
