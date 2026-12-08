#!/bin/sh
set -eu

SERVICE="${SERVICE:-all}"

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
  all)
    export GITZMO_LISTEN=1
    pnpm --filter @gitzmo/api start &
    pnpm --filter @gitzmo/worker start &
    exec pnpm --filter @gitzmo/web start
    ;;
  *)
    echo "Unknown SERVICE='$SERVICE' (expected web|api|worker|all)" >&2
    exit 1
    ;;
esac
