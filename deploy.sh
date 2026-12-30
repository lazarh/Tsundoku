#!/usr/bin/env bash
# Build and deploy Tsundoku to a Docker Swarm manager.
#
# CLI deploy (build + push + stack update):
#   ./deploy.sh
#
# Build/push images only (e.g. before "Re-pull image and redeploy" in Portainer):
#   BUILD_ONLY=1 ./deploy.sh
#
# Environment overrides:
#   STACK=tsundoku
#   IMAGE_BASE=git.lazarh.work/d3f/tsundoku
#   TAG=latest
#   APP_PORT=3005
#   PUBLIC_URL=http://localhost:3005
#   DB_NODE=dev APP_NODE=dev
#   GOOGLE_BOOKS_API_KEY=...
#   SERPER_API_KEY=...
#   OPENAI_API_KEY=...
#   OPENAI_MODEL=gpt-4o-mini
#   REGISTRATION_INVITE_CODE=...
#   APP_ADMIN_EMAILS=admin@example.com
set -euo pipefail

cd "$(dirname "$0")"

# Optional local env file for secrets/keys (gitignored).
if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

STACK="${STACK:-tsundoku}"
IMAGE_BASE="${IMAGE_BASE:-git.lazarh.work/d3f/tsundoku}"
TAG="${TAG:-latest}"
APP_PORT="${APP_PORT:-3005}"
PUBLIC_URL="${PUBLIC_URL:-http://localhost:3005}"
DB_NODE="${DB_NODE:-dev}"
APP_NODE="${APP_NODE:-dev}"
GOOGLE_BOOKS_API_KEY="${GOOGLE_BOOKS_API_KEY:-}"
SERPER_API_KEY="${SERPER_API_KEY:-}"
OPENAI_API_KEY="${OPENAI_API_KEY:-}"
OPENAI_MODEL="${OPENAI_MODEL:-gpt-4o-mini}"
OPENAI_BASE_URL="${OPENAI_BASE_URL:-}"
REGISTRATION_INVITE_CODE="${REGISTRATION_INVITE_CODE:-}"
APP_ADMIN_EMAILS="${APP_ADMIN_EMAILS:-}"
BUILD_ONLY="${BUILD_ONLY:-0}"

SWARM_STATE="$(docker info --format '{{.Swarm.LocalNodeState}}' 2>/dev/null || echo unknown)"
if [ "$SWARM_STATE" != "active" ] ||
  ! docker info --format '{{.Swarm.ControlAvailable}}' | grep -q true; then
  echo "This node is not a Swarm manager." >&2
  exit 1
fi

# Placement constraints use the Swarm node hostname from `docker node ls`
# (e.g. `dev`), NOT a DNS name like `dev.house.local`. A mismatch leaves the
# Postgres task Pending with "no suitable node".
for role_node in "DB_NODE:$DB_NODE" "APP_NODE:$APP_NODE"; do
  role="${role_node%%:*}"
  node="${role_node#*:}"
  if ! docker node ls --format '{{.Hostname}}' | grep -qx "$node"; then
    echo "$role='$node' is not a Swarm node hostname." >&2
    echo "Use a value from: docker node ls" >&2
    docker node ls --format '    {{.Hostname}}' >&2
    exit 1
  fi
done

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

echo "==> building image"
docker build --target runner -t "${IMAGE_BASE}:${TAG}" .

echo "==> pushing image"
docker push "${IMAGE_BASE}:${TAG}"

if [ "$BUILD_ONLY" = "1" ]; then
  echo "Build/push complete; redeploy the stack from Portainer."
  exit 0
fi

echo "==> deploying stack"
APP_IMAGE="${IMAGE_BASE}:${TAG}" \
  APP_REPLICAS=1 \
  APP_PORT="$APP_PORT" \
  PUBLIC_URL="$PUBLIC_URL" \
  DB_NODE="$DB_NODE" \
  APP_NODE="$APP_NODE" \
  GOOGLE_BOOKS_API_KEY="$GOOGLE_BOOKS_API_KEY" \
  SERPER_API_KEY="$SERPER_API_KEY" \
  OPENAI_API_KEY="$OPENAI_API_KEY" \
  OPENAI_MODEL="$OPENAI_MODEL" \
  OPENAI_BASE_URL="$OPENAI_BASE_URL" \
  REGISTRATION_INVITE_CODE="$REGISTRATION_INVITE_CODE" \
  APP_ADMIN_EMAILS="$APP_ADMIN_EMAILS" \
  docker stack deploy --with-registry-auth --resolve-image never -c stack.yml "$STACK"

echo "==> waiting for the app to converge (migrations run on startup)"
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
  docker service logs --tail 100 "${STACK}_app" >&2 || true
  exit 1
fi

echo "OK: http://127.0.0.1:${APP_PORT}/sign-in -> 200"
echo "Public URL: ${PUBLIC_URL}"
