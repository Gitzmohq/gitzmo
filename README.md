<p align="center">
  <img src="brand/gitzmo-teal.svg" alt="Gitzmo" width="96" height="96" />
</p>

# Gitzmo

Open-source GitHub App that visualizes repos, PRs, commits, comments, changesets, Actions and tests — and runs AI PR reviews with **your own AI key**.

Gitzmo posts review comments, builds an AI changelog from merged PRs and commits, and uses Better Auth’s organization plugin for invites, roles and permissions. An MCP server lets coding agents read data and take actions with the same role checks as the app.

> Self-host first. Hosted extras (SSO, billing, …) live under `proprietary/` when they land.

## Stack

- **Web:** TanStack Start + Router, TanStack Store (UI state), Vercel UI SDK, Tailwind v4
- **API:** Hono (webhooks, MCP, REST)
- **Worker:** pg-boss consumers (stub)
- **Data:** Postgres + Drizzle
- **Auth:** Better Auth + organization plugin + `createAccessControl`
- **AI:** Vercel AI SDK (BYOK; multi-provider)

## Monorepo

```text
apps/web          TanStack Start app
apps/api          Hono ingress
apps/worker       Background jobs
packages/*        Shared @gitzmo/* libraries
proprietary/      Paid/hosted features (LICENSE_PROPRIETARY)
docker/           Multi-mode image + compose
scripts/install.sh  One-command self-host stub
```

## Quick start (dev)

```bash
pnpm install
pnpm dev:web
```

Open [http://localhost:3000](http://localhost:3000) for the UI SDK SSR hydration spike.

```bash
pnpm --filter @gitzmo/api dev   # optional ingress stub on :8787
```

Copy `.env.example` to `.env` before wiring auth or the database.

## Self-host (stub)

```bash
sh scripts/install.sh
docker compose -f docker/docker-compose.yml up --build
```

## License

Open core, Dokploy-style:

- Everything except `proprietary/` — **Apache-2.0** (`LICENSE.md`)
- `proprietary/` — **LICENSE_PROPRIETARY**

Contributors sign the [CLA](./CLA.md). See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Status

This repository is an initial scaffold: monorepo layout, licensing, CI, auth/schema stubs, and a proven TanStack Start + UI SDK SSR path. Reviews, changelog, MCP tools and the install flow come next.
