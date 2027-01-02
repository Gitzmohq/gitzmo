#!/bin/sh
# Gitzmo one-command self-host installer (local Compose with bundled Postgres).
# Prefer: download, inspect, verify checksum, then run. Do not pipe blindly in production.
# For a VPS with Caddy + Neon, see docs/deploy-vps.md instead.
# Interactive database choice: pnpm gitzmo setup
set -eu

echo "Gitzmo install (local Compose + bundled Postgres)"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required. Install Docker, then re-run this script." >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose is required (docker compose)." >&2
  exit 1
fi

ROOT_DIR=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
cd "$ROOT_DIR"

if command -v pnpm >/dev/null 2>&1; then
  echo "Running: pnpm gitzmo setup --db=bundled -y"
  pnpm gitzmo setup --db=bundled -y
  exit $?
fi

echo "pnpm not found; writing a minimal .env and starting Compose."
ENV_FILE="$ROOT_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
  AUTH_SECRET=$(dd if=/dev/urandom bs=32 count=1 2>/dev/null | base64 | tr -d '\n+/=' | head -c 43)
  KEK=$(dd if=/dev/urandom bs=32 count=1 2>/dev/null | base64 | tr -d '\n')
  PG_PASSWORD=$(dd if=/dev/urandom bs=24 count=1 2>/dev/null | base64 | tr -d '\n+/=' | head -c 32)
  cat > "$ENV_FILE" <<EOF
NODE_ENV=production
POSTGRES_USER=gitzmo
POSTGRES_PASSWORD=${PG_PASSWORD}
POSTGRES_DB=gitzmo
DATABASE_URL=
COMPOSE_PROFILES=with-postgres
BETTER_AUTH_SECRET=${AUTH_SECRET}
BETTER_AUTH_URL=http://localhost:3000
APP_URL=http://localhost:3000
API_URL=http://localhost:8787
GITZMO_KEK=${KEK}
GITZMO_KEK_ID=local-1
EMAIL_PROVIDER=console
EOF
  echo "Wrote $ENV_FILE (secrets not printed)."
else
  echo "Using existing $ENV_FILE"
  # Upgrade path: old installs had DATABASE_URL=postgres://gitzmo:gitzmo@postgres/... and no POSTGRES_PASSWORD.
  if command -v pnpm >/dev/null 2>&1; then
    pnpm gitzmo migrate-env || true
  fi
fi

echo "Starting: docker compose --profile with-postgres up --build -d"
docker compose --profile with-postgres up --build -d

echo "Waiting for /healthz..."
i=0
while [ "$i" -lt 60 ]; do
  if curl -fsS "http://127.0.0.1:8787/healthz" >/dev/null 2>&1 \
    && curl -fsS "http://127.0.0.1:3000/healthz" >/dev/null 2>&1; then
    echo "OK: api and web /healthz returned success."
    echo "Open http://localhost:3000 - see docs/self-hosting.md"
    exit 0
  fi
  i=$((i + 1))
  sleep 2
done

echo "Timed out waiting for healthchecks. Try: docker compose --profile with-postgres logs" >&2
exit 1
