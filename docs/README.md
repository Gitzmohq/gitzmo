# Gitzmo docs

- [Self-hosting (Compose, env, GitHub App, reverse proxy)](./self-hosting.md)
- [VPS deploy (Docker Compose + Caddy + Neon)](./deploy-vps.md)

## Milestone 2 — connecting repos

### GitHub App

Use the **Gitzmo Bot** GitHub App (`gitzmo-bot`, App ID `6111260`).

**Webhook URL (API service, not TanStack Start):**

```text
https://<your-api-host>/webhooks/github
```

Local default: `http://localhost:8787/webhooks/github`

Subscribe the app to these events:

- `repository`
- `pull_request`
- `pull_request_review`
- `pull_request_review_comment`
- `issue_comment`
- `push`
- `check_run`
- `check_suite`
- `workflow_run`

GitHub delivers `installation` and `installation_repositories` to every app automatically — do not list them in the manifest `default_events` (GitHub rejects the manifest if you do).

Setup URL / redirect after install: `http://localhost:3000/setup` (or your `APP_URL/setup`).

### Local webhook tunneling

The Hono API must be reachable by GitHub. Two common options:

**smee.io**

1. Create a channel at [smee.io](https://smee.io).
2. Set the GitHub App webhook URL to the smee payload URL.
3. Forward locally:

```bash
npx smee -u https://smee.io/<id> -t http://localhost:8787/webhooks/github
pnpm dev:api
```

**cloudflared**

```bash
cloudflared tunnel --url http://localhost:8787
# Set the GitHub App webhook URL to https://<tunnel>/webhooks/github
pnpm dev:api
```

Also run the worker (or set `GITZMO_WEBHOOK_INLINE=1` for single-process inline handling):

```bash
pnpm dev:worker
```

### Environment

Copy `.env.example` → `.env`. New / relevant vars for this milestone:

| Variable                       | Purpose                                                   |
| ------------------------------ | --------------------------------------------------------- |
| `GITHUB_APP_ID`                | App ID (`6111260`)                                        |
| `GITHUB_APP_PRIVATE_KEY`       | PEM private key (`\n` escaped OK)                         |
| `GITHUB_WEBHOOK_SECRET`        | Webhook HMAC secret                                       |
| `GITHUB_APP_SLUG`              | Install URL slug (default `gitzmo-bot`)                   |
| `GITZMO_KEK` / `GITZMO_KEK_ID` | Envelope encryption for cached installation tokens        |
| `GITZMO_WEBHOOK_INLINE`        | `1` to process webhooks in-process (CI/dev)               |
| `API_URL`                      | Optional public API base URL for docs/ops                 |
| `DATABASE_APP_URL`             | Optional least-privilege DB URL for the `gitzmo_app` role |

Migrations run as the DB owner. Request paths use `withOrgRls()` which `SET LOCAL ROLE gitzmo_app` and sets `app.org_id` under **FORCE ROW LEVEL SECURITY**.

### Neon / serverless Postgres

`createDb()` configures postgres.js with `idle_timeout: 20`, `max_lifetime: 30m`, `connect_timeout: 10`, and `prepare: false` so idle pool connections are closed before Neon scale-to-zero kills them. Idempotent reads get a single automatic retry on `ECONNRESET` / connection-terminated errors (writes and in-transaction queries do not).

### Connect flow

1. Org **admin/owner** opens **Connections** and clicks **Connect GitHub**.
2. Browser goes to `https://github.com/apps/gitzmo-bot/installations/new?state=…` with a signed, expiring state bound to the Gitzmo org + user.
3. GitHub redirects to `/setup` with `installation_id` + `state`.
4. Gitzmo verifies the state, checks the installation is administrable via the user’s GitHub OAuth token, and links installation ↔ org (multiple installations per org allowed).
5. Repos are imported and queued for backfill; webhooks keep PRs/commits/checks in sync.
