#!/bin/sh
# Gitzmo one-command self-host installer (stub).
# Modeled on Dokploy: check Docker, write .env with generated secrets, start Compose.
# Prefer: download, inspect, verify checksum, then run — do not pipe blindly in production.
set -eu

echo "Gitzmo install (stub)"
echo "This first-pass script only prepares a local docker-compose stack."

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required. Install Docker, then re-run this script." >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose is required (docker compose)." >&2
  exit 1
fi

ROOT_DIR=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
ENV_FILE="$ROOT_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
  AUTH_SECRET=$(dd if=/dev/urandom bs=32 count=1 2>/dev/null | base64 | tr -d '\n')
  KEK=$(dd if=/dev/urandom bs=32 count=1 2>/dev/null | base64 | tr -d '\n')
  cat > "$ENV_FILE" <<EOF
DATABASE_URL=postgres://gitzmo:gitzmo@postgres:5432/gitzmo
BETTER_AUTH_SECRET=${AUTH_SECRET}
BETTER_AUTH_URL=http://localhost:3000
GITZMO_KEK=${KEK}
GITZMO_KEK_ID=local-1
SERVICE=all
EOF
  echo "Wrote $ENV_FILE (secrets not printed)."
else
  echo "Using existing $ENV_FILE"
fi

echo "Next: cd \"$ROOT_DIR\" && docker compose -f docker/docker-compose.yml up --build"
echo "Then open the setup page once /healthz succeeds."
