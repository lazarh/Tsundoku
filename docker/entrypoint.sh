#!/bin/sh
# Builds runtime configuration from mounted Docker secrets, then starts Next.
set -e

if [ -n "${DATABASE_PASSWORD_FILE:-}" ] && [ -f "${DATABASE_PASSWORD_FILE}" ]; then
  DB_PASSWORD="$(cat "${DATABASE_PASSWORD_FILE}")"
  export DATABASE_URL="postgresql://${DB_USER:-tsundoku}:${DB_PASSWORD}@${DB_HOST:-db}:5432/${DB_NAME:-tsundoku}?schema=public"
fi

if [ -n "${AUTH_SECRET_FILE:-}" ] && [ -f "${AUTH_SECRET_FILE}" ]; then
  export AUTH_SECRET="$(cat "${AUTH_SECRET_FILE}")"
fi

exec "$@"
