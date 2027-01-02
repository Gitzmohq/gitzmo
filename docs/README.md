# Gitzmo docs

- [Self-hosting (Compose, env, GitHub App, reverse proxy, in-app updates)](./self-hosting.md)
- [VPS deploy (Docker Compose + Caddy + Neon)](./deploy-vps.md)
- [Optional features (CLI, Overview customization, maps, Code City, Explain, Bug Detection, MCP)](./features.md)

## Milestone 2: connecting repos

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

GitHub delivers `installation` and `installation_repositories` to every app automatically: do not list them in the manifest `default_events` (GitHub rejects the manifest if you do).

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

`createDb()` configures postgres.js with `idle_timeout: 20`, `max_lifetime: 30m`, `connect_timeout: 10`, `keep_alive: 30`, and `prepare: false` so idle pool connections are closed before Neon scale-to-zero kills them. postgres.js drops a dead connection from the pool and opens a new one on the next query. Idempotent reads get a single automatic retry on `ECONNRESET` / connection-terminated errors (writes and in-transaction queries do not). The worker poll loop catches those connection failures and retries with capped exponential backoff plus jitter instead of exiting.

### Connect flow

1. Org **admin/owner** opens **Connections** and clicks **Connect GitHub**.
2. Browser goes to `https://github.com/apps/gitzmo-bot/installations/new?state=…` with a signed, expiring state bound to the Gitzmo org + user.
3. GitHub redirects to `/setup` with `installation_id` + `state`.
4. Gitzmo verifies the signed state, obtains a short-lived GitHub App user-to-server token, confirms the signed-in admin can administer that installation, then links installation ↔ org (multiple installations per org allowed). If ownership cannot be verified, connect fails closed.
5. Repos are imported and queued for backfill; webhooks keep PRs/commits/checks in sync.

## Milestone 3: BYOK AI PR reviews

### What it does

- Org admins configure a provider + model + API key under **Settings → AI**. Keys are envelope-encrypted with `GITZMO_KEK` and are never returned to the browser or logged.
- On `pull_request` `opened` / `synchronize` / `reopened` / `ready_for_review`, the worker runs `review.run` (skipped for drafts unless the repo setting allows it).
- The job fetches the PR diff, applies ignore-path globs, chunks large diffs, calls the Vercel AI SDK with the org key, then posts a summary comment, optional inline review comments, and a **Gitzmo AI review** check run.
- Re-run by commenting `@<GITHUB_APP_SLUG> review` on the PR (e.g. `@gitzmo-bot review` or `@gitzmo-review review`). The slug is taken from `GITHUB_APP_SLUG` / the app config - not hardcoded.
- Per-repo settings (enable, ignore globs, strictness, draft reviews) live on the repository page. Review history is on `/$org/repos/$repoId/pulls/$pullNumber`.

### GitHub App permission upgrades (existing apps)

If you already created the app from an older manifest, update it in GitHub → App settings → Permissions & events:

| Permission      | Required level | Why                                       |
| --------------- | -------------- | ----------------------------------------- |
| `checks`        | **write**      | Create/update the AI review check run     |
| `issues`        | **write**      | Post the PR summary comment               |
| `pull_requests` | **write**      | Inline review comments (already required) |

Events already required for M2 remain sufficient (`pull_request`, `issue_comment`, `check_run`, …). The template is `app-manifest.template.json`.

### Environment

Same as M2. `GITZMO_KEK` is **required** to store and use BYOK keys (not only for installation token cache).

| Variable          | Purpose                                           |
| ----------------- | ------------------------------------------------- |
| `GITZMO_KEK`      | AES-256-GCM key (32 bytes, base64)                |
| `GITZMO_KEK_ID`   | Key id stored next to ciphertext (rotation)       |
| `GITHUB_APP_SLUG` | Bot mention slug (`gitzmo-bot` / `gitzmo-review`) |

### Verify end-to-end

1. `pnpm db:migrate` (applies `0004_ai_reviews`).
2. Run `pnpm dev:web`, `pnpm dev:api`, `pnpm dev:worker` (and a webhook tunnel).
3. Ensure the GitHub App has **checks: write** and **issues: write**.
4. In the org: **Settings → AI** → set provider/model/API key → Save.
5. Open a repo → enable AI review, set ignore paths/strictness as needed.
6. Open or push to a PR on a connected repo. Confirm a check run + summary comment appear.
7. Comment `@<your-app-slug> review` and confirm a new run in Gitzmo’s PR review history page.
