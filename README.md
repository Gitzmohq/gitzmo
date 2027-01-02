<p align="center">
  <img src="brand/gitzmo-teal.svg" alt="Gitzmo" width="96" height="96" />
</p>

# Gitzmo

Open-source GitHub App that visualizes repos, PRs, commits, comments, changesets, Actions and tests, and runs AI PR reviews with **your own AI key**.

Gitzmo posts review comments, builds modular insights (maps, Code City, blast radius), runs evidence-gated Bug Detection with `/llms.txt` agent docs, explains code with BYOK AI, and exposes an authenticated MCP server so coding agents can read org data with the same role checks as the app. Better Auth’s organization plugin covers invites, roles, and permissions.

> Self-host first. Hosted extras (SSO, billing, …) live under `proprietary/` when they land.

## Highlights

| Area                      | What shipped                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Modular features CLI      | Interactive `pnpm features` / `pnpm gitzmo features` with analytics, timeline, maps, city, explain, bugs, MCP |
| Org Overview              | Customizable 3-column dashboard: drag-and-drop reorder, edge-drag resize, Manage widgets, persisted layout    |
| Code Index + Map + Impact | Repo indexing, dependency/architecture map, PR blast-radius analysis                                          |
| Modularity + Code City    | 2D community graph and 3D Code City with historical scrubbing                                                 |
| Bug Detection             | Evidence-gated Bugs tab + Overview widget, on-demand `code.bugscan`, `/llms.txt` + `SKILL.md` agent flow      |
| AI Explain + MCP          | Explain drawer on visualizations, impact-aware reviews, Streamable HTTP `/mcp` tools                          |

![Organization Overview](apps/web/public/screenshots/org-overview.png)

![Overview Customize mode](apps/web/public/screenshots/org-overview-customize.png)

![Repo Map](apps/web/public/screenshots/repo-map.png)

![Code City](apps/web/public/screenshots/code-city-3d.png)

![Bugs tab](apps/web/public/screenshots/bugs-tab.png)

![Bug detail drawer](apps/web/public/screenshots/bugs-drawer.png)

More screenshots and setup detail: [docs/features.md](./docs/features.md).

## Stack

- **Web:** TanStack Start + Router, TanStack Store (UI state), Vercel UI SDK, Tailwind v4
- **API:** Hono (webhooks, MCP, REST)
- **Worker:** DB-backed job consumers (webhook ingest, repo sync, indexing, reviews)
- **Data:** Postgres + Drizzle (+ FORCE RLS / `gitzmo_app`)
- **Auth:** Better Auth email/password + organization plugin + `createAccessControl`
- **AI:** Vercel AI SDK (BYOK; multi-provider)

## Monorepo

```text
apps/web          TanStack Start app
apps/api          Hono ingress (GitHub webhooks + /mcp)
apps/worker       Background jobs
packages/*        Shared @gitzmo/* libraries
docs/             Setup notes (webhooks, GitHub App, features)
proprietary/      Paid/hosted features (LICENSE_PROPRIETARY)
docker/           Multi-mode image + compose
packages/cli      Self-host setup / reset CLI (`pnpm gitzmo setup`)
scripts/install.sh  One-command self-host stub
```

## Quick start (dev)

```bash
cp .env.example .env
# Set DATABASE_URL, BETTER_AUTH_SECRET (32+ chars),
# GITHUB_APP_PRIVATE_KEY, GITHUB_WEBHOOK_SECRET, GITZMO_KEK,
# and GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET for Connect GitHub
pnpm install
pnpm features --all -y
pnpm db:migrate
pnpm dev:web
```

Open [http://localhost:3000](http://localhost:3000). On first run, create the owner account with email and password, create an org, then **Connections → Connect GitHub**.

```bash
pnpm dev:api      # webhooks on :8787  → POST /webhooks/github ; MCP → /mcp
pnpm dev:worker   # processes webhook.ingest, sync.repo, reviews, index, impact, explain, bugscan
```

### Optional features

```bash
pnpm features                     # interactive: arrows, Space to toggle, Enter to confirm
pnpm features --features analytics,timeline,map,impact,city,explain,bug-detection,mcp
pnpm features --all
pnpm features --none              # core app only (CI / Docker)
```

Selection is saved to `gitzmo.features.json`. Set `GITZMO_FEATURES` to override the file in CI or Docker (`all`, `none`, or a comma-separated list). Full catalog: [docs/features.md](./docs/features.md).

Webhook tunneling and the exact GitHub App event list: [docs/README.md](./docs/README.md).

## Self-host (Docker Compose)

```bash
# Interactive: choose bundled Postgres or paste an existing DATABASE_URL
pnpm gitzmo setup

# Scripted bundled install
pnpm gitzmo setup --db=bundled -y
# or: sh scripts/install.sh

# Existing / Neon database
pnpm gitzmo setup --db=external --database-url='postgres://...' -y

# Wipe local containers/volumes (incl. gitzmo_pg) and set up again
pnpm gitzmo reset

# VPS: Caddy HTTPS + external Neon (no bundled Postgres)
# docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Bundled Postgres has no default password (setup generates one), stays on the Compose network by default, and auto-fills `DATABASE_URL` from `POSTGRES_*` when it is empty. Admins can update the connection URI under **Settings → Database**.

Docs: [docs/self-hosting.md](./docs/self-hosting.md), [docs/deploy-vps.md](./docs/deploy-vps.md).

## License

Open core, Dokploy-style:

- Everything except `proprietary/` - **Apache-2.0** (`LICENSE.md`)
- `proprietary/` - **LICENSE_PROPRIETARY**

Contributors sign the [CLA](./CLA.md). See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Status

Milestones 1-3 (auth, GitHub App, sync, BYOK AI reviews) plus modular features through Phase 4 (maps, modularity, Code City, Explain, MCP) and Bug Detection (`bug-detection`, `/llms.txt`, Overview Bugs widget) are on this branch. Enable modules with `pnpm features`.

The hosted instance may enable an optional private-beta allowlist (`BETA_ALLOWED_GITHUB_LOGINS` / `BETA_ALLOWED_EMAILS`) and notice (`BETA_NOTICE_ENABLED`). Self-hosters leave these unset for open access - see [docs/self-hosting.md](./docs/self-hosting.md).

After pulling schema changes, run `pnpm db:migrate` again. CI runs migrate, auth `get-session`, and a signed fixture webhook against the API.
