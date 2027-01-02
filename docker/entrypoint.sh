#!/bin/sh
set -eu

SERVICE="${SERVICE:-all}"

# When DATABASE_URL is empty and bundled Postgres credentials are present,
# derive the Compose-network URL so migrate/web/api/worker all agree.
# Password is URL-encoded (Node encodeURIComponent).
resolve_database_url() {
  if [ -n "${DATABASE_URL:-}" ]; then
    return 0
  fi
  if [ -z "${POSTGRES_PASSWORD:-}" ]; then
    echo "DATABASE_URL is required (or set POSTGRES_PASSWORD for the bundled Postgres profile)." >&2
    exit 1
  fi
  USER_NAME="${POSTGRES_USER:-gitzmo}"
  DB_NAME="${POSTGRES_DB:-gitzmo}"
  HOST_NAME="${POSTGRES_HOST:-postgres}"
  ENCODED_USER=$(
    POSTGRES_USER="$USER_NAME" node -e 'process.stdout.write(encodeURIComponent(process.env.POSTGRES_USER || ""))'
  )
  ENCODED_DB=$(
    POSTGRES_DB="$DB_NAME" node -e 'process.stdout.write(encodeURIComponent(process.env.POSTGRES_DB || ""))'
  )
  ENCODED_PASSWORD=$(
    POSTGRES_PASSWORD="$POSTGRES_PASSWORD" node -e 'process.stdout.write(encodeURIComponent(process.env.POSTGRES_PASSWORD || ""))'
  )
  DATABASE_URL="postgres://${ENCODED_USER}:${ENCODED_PASSWORD}@${HOST_NAME}:5432/${ENCODED_DB}"
  export DATABASE_URL
}

resolve_database_url

case "$SERVICE" in
  web)
    exec pnpm --filter @gitzmo/web start
    ;;
  api)
    export GITZMO_LISTEN=1
    exec pnpm --filter @gitzmo/api start
    ;;
  worker)
    exec pnpm --filter @gitzmo/worker start
    ;;
  migrate)
    exec pnpm --filter @gitzmo/db start:migrate
    ;;
  all)
    export GITZMO_LISTEN=1
    pnpm --filter @gitzmo/api start &
    pnpm --filter @gitzmo/worker start &
    exec pnpm --filter @gitzmo/web start
    ;;
  *)
    echo "Unknown SERVICE='$SERVICE' (expected web|api|worker|migrate|all)" >&2
    exit 1
    ;;
esac
