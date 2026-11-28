#!/bin/sh
set -e

# Database URL: prefer a mounted secret, fall back to a plain environment
# variable so the stack also works when values are passed from Portainer.
if [ -n "${DATABASE_PASSWORD_FILE:-}" ] && [ -f "${DATABASE_PASSWORD_FILE}" ]; then
  DB_PASSWORD="$(cat "${DATABASE_PASSWORD_FILE}")"
  export DATABASE_URL="postgresql://${DB_USER:-tsundoku}:${DB_PASSWORD}@${DB_HOST:-db}:5432/${DB_NAME:-tsundoku}?schema=public"
elif [ -n "${DATABASE_PASSWORD:-}" ]; then
  export DATABASE_URL="postgresql://${DB_USER:-tsundoku}:${DATABASE_PASSWORD}@${DB_HOST:-db}:5432/${DB_NAME:-tsundoku}?schema=public"
fi

if [ -n "${AUTH_SECRET_FILE:-}" ] && [ -f "${AUTH_SECRET_FILE}" ]; then
  export AUTH_SECRET="$(cat "${AUTH_SECRET_FILE}")"
fi

# Apply migrations before serving. This makes redeploys self-contained (e.g.
# from Portainer) and retries while Postgres finishes starting.
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  attempt=1
  while [ "$attempt" -le 60 ]; do
    echo "migrate: applying pending migrations (attempt $attempt)"
    if prisma migrate deploy; then
      echo "migrate: schema is up to date"
      break
    fi
    echo "migrate: database not ready, retrying in 3s"
    attempt=$((attempt + 1))
    sleep 3
  done

  if [ "$attempt" -gt 60 ]; then
    echo "migrate: gave up waiting for the database" >&2
    exit 1
  fi
fi

exec "$@"
