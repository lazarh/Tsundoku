#!/bin/sh
# Applies pending migrations, retrying until Postgres accepts connections.
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  : "${DB_USER:?DB_USER is required}"
  : "${DB_NAME:?DB_NAME is required}"
  : "${DATABASE_PASSWORD_FILE:?DATABASE_PASSWORD_FILE is required}"

  DB_PASSWORD="$(cat "${DATABASE_PASSWORD_FILE}")"
  DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST:-db}:5432/${DB_NAME}?schema=public"
  export DATABASE_URL
fi

attempt=1
while [ "$attempt" -le 60 ]; do
  echo "migrate: applying pending migrations (attempt $attempt)"
  if pnpm prisma migrate deploy; then
    echo "migrate: schema is up to date"
    exit 0
  fi
  echo "migrate: database not ready, retrying in 3s"
  attempt=$((attempt + 1))
  sleep 3
done

echo "migrate: gave up waiting for the database" >&2
exit 1
