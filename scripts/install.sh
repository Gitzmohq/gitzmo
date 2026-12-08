#!/bin/sh
# Gitzmo one-command self-host installer (local Compose with bundled Postgres).
# Modeled on Dokploy: check Docker, write .env with generated secrets, start Compose.
# Prefer: download, inspect, verify checksum, then run — do not pipe blindly in production.
# For a VPS with Caddy + Neon, see docs/deploy-vps.md instead.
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
ENV_FILE="$ROOT_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
  AUTH_SECRET=$(dd if=/dev/urandom bs=32 count=1 2>/dev/null | base64 | tr -d '\n')
  KEK=$(dd if=/dev/urandom bs=32 count=1 2>/dev/null | base64 | tr -d '\n')
  cat > "$ENV_FILE" <<EOF
NODE_ENV=production
DATABASE_URL=postgres://gitzmo:gitzmo@postgres:5432/gitzmo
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
fi

echo "Starting: docker compose --profile with-postgres up --build -d"
cd "$ROOT_DIR"
docker compose --profile with-postgres up --build -d

echo "Waiting for /healthz…"
i=0
while [ "$i" -lt 60 ]; do
  if curl -fsS "http://127.0.0.1:8787/healthz" >/dev/null 2>&1 \
    && curl -fsS "http://127.0.0.1:3000/healthz" >/dev/null 2>&1; then
    echo "OK — api and web /healthz returned success."
    echo "Open http://localhost:3000 — see docs/self-hosting.md"
    exit 0
  fi
  i=$((i + 1))
  sleep 2
done

echo "Timed out waiting for healthchecks. Try: docker compose --profile with-postgres logs" >&2
exit 1
