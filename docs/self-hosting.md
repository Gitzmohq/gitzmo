# Self-hosting Gitzmo

Host-agnostic container deploy. The recommended path is a single VPS with Docker Compose (see [deploy-vps.md](./deploy-vps.md)). The same images work on Dokploy, Railway, Fly, or any OCI host.

## Images

One multi-mode image (`docker/Dockerfile`) selected by `SERVICE`:

| `SERVICE` | Process                                       |
| --------- | --------------------------------------------- |
| `web`     | TanStack Start SSR (`apps/web`, port 3000)    |
| `api`     | Hono ingress (`apps/api`, port 8787)          |
| `worker`  | Background jobs (`apps/worker`)               |
| `migrate` | One-shot Drizzle migrate (exits 0 on success) |
| `all`     | api + worker + web in one container (dev-ish) |

Build:

```bash
docker build -f docker/Dockerfile -t gitzmo:local .
```

Secrets come only from the environment / Compose `env_file`. Never bake `.env` into the image (see `.dockerignore`).

## Compose (local / generic)

```bash
cp .env.example .env
# Fill secrets; for bundled Postgres use the DATABASE_URL below.

docker compose --profile with-postgres up --build
```

Services: `migrate` (once), `web`, `api`, `worker`, and optional `postgres` (`with-postgres` profile).

Health:

- Web: `GET /healthz` → 200
- API: `GET /healthz` → 200

## Environment variables per service

### Shared / Postgres

| Variable           | Required | Notes                                                                                         |
| ------------------ | -------- | --------------------------------------------------------------------------------------------- |
| `DATABASE_URL`     | yes      | Owner/direct URL used by **migrate** and by apps unless `DATABASE_APP_URL` is set for runtime |
| `DATABASE_APP_URL` | no       | Least-privilege `gitzmo_app` role URL                                                         |

Bundled Postgres profile default:

```text
DATABASE_URL=postgres://gitzmo:gitzmo@postgres:5432/gitzmo
```

Production should point `DATABASE_URL` at Neon (or other hosted Postgres), not the bundled service.

### `web`

| Variable                                                       | Required           | Notes                                                                                                |
| -------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`                                           | yes                | ≥32 chars                                                                                            |
| `BETTER_AUTH_URL` / `APP_URL`                                  | yes                | Public web origin, e.g. `https://app.example.com`                                                    |
| `GITHUB_APP_ID` / `GITHUB_APP_SLUG` / `GITHUB_APP_PRIVATE_KEY` | for Connect GitHub | Installation flow (repo access; not used for user login)                                             |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`                    | for Connect GitHub | App OAuth client. Used only to verify the installer can administer the installation                  |
| `EMAIL_PROVIDER` / `EMAIL_FROM` / `RESEND_API_KEY`             | invites + resets   | `console` or `resend` (password reset emails)                                                        |
| `API_URL`                                                      | no                 | Public API origin (docs/ops)                                                                         |
| `BETA_ALLOWED_GITHUB_LOGINS`                                   | no                 | Optional private-beta allowlist (GitHub logins). Empty/unset = open access.                          |
| `BETA_ALLOWED_EMAILS`                                          | no                 | Optional private-beta allowlist (verified emails only). Empty/unset = open access.                   |
| `BETA_NOTICE_ENABLED`                                          | no                 | `1` / `true` / `yes` / `on` shows an invite-only beta notice in the UI                               |
| `GITZMO_FEATURES`                                              | no                 | Override `gitzmo.features.json` (`all`, `none`, or comma-separated feature IDs)                      |
| `GITZMO_VERSION` / `GITZMO_GIT_SHA` / `GITZMO_BUILD_TIME`      | no                 | Baked at image build (Compose build args). Shown in Settings → Updates                               |
| `GITZMO_GITHUB_REPO` / `GITZMO_GITHUB_REF`                     | no                 | Upstream for update checks (default `Gitzmohq/gitzmo` / `main`)                                      |
| `GITZMO_UPDATE_CHECK_ENABLED`                                  | no                 | Default on. Set `0` / `false` to disable periodic GitHub checks                                      |
| `GITZMO_UPDATE_CHECK_INTERVAL_MS`                              | no                 | Cache TTL for checks (default 6h)                                                                    |
| `GITZMO_UPDATER_URL` / `GITZMO_UPDATER_TOKEN`                  | for one-click      | Internal updater URL + shared secret (min 16 chars). Owners only can trigger                         |
| `GITZMO_COMPOSE_FILES`                                         | no                 | Comma-separated Compose files for the updater (default `docker-compose.yml,docker-compose.prod.yml`) |
| `COMPOSE_PROFILES`                                             | no                 | Profiles to keep active during one-click updates (e.g. `with-updater`)                               |
| `GITZMO_COMPOSE_PROJECT_NAME`                                  | no                 | Compose project name (`-p`). Auto-detected from the updater container labels                         |
| `GITZMO_HOST_PROJECT_DIR`                                      | for one-click      | Absolute host path of this checkout. Required so the updater mounts the repo at the same path        |

### `api`

| Variable                                   | Required          | Notes                                         |
| ------------------------------------------ | ----------------- | --------------------------------------------- |
| `DATABASE_URL`                             | yes               |                                               |
| `GITHUB_WEBHOOK_SECRET`                    | yes (webhooks)    | HMAC secret                                   |
| `GITHUB_APP_ID` / `GITHUB_APP_PRIVATE_KEY` | for app API calls |                                               |
| `GITZMO_KEK` / `GITZMO_KEK_ID`             | required          | 32-byte base64 KEK (tokens + BYOK AI keys)    |
| `PORT`                                     | no                | Default `8787`                                |
| `GITZMO_WEBHOOK_INLINE`                    | no                | `1` = process webhooks in-process (no worker) |
| `GITZMO_FEATURES`                          | no                | Must include `mcp` for `/mcp` (else 501)      |
| `API_URL`                                  | no                | Public API origin used in MCP client snippets |

MCP: when the `mcp` feature is enabled, Streamable HTTP tools are served at `https://<api-host>/mcp`. Org admins create `gz_` API keys under **Settings → API Keys & MCP**.

### `worker`

| Variable                                                             | Required                           | Notes                                                                        |
| -------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------- |
| `DATABASE_URL`                                                       | yes                                |                                                                              |
| `GITHUB_APP_ID` / `GITHUB_APP_PRIVATE_KEY` / `GITHUB_WEBHOOK_SECRET` | for `sync.repo` / ingest           |                                                                              |
| `GITZMO_KEK` / `GITZMO_KEK_ID`                                       | installation tokens + BYOK AI keys |                                                                              |
| `GITZMO_WORKER_POLL_MS`                                              | no                                 | Default `2000`                                                               |
| `GITZMO_FEATURES`                                                    | no                                 | Enables optional jobs (analytics, code.index, impact, explain, code.bugscan) |
| `GITZMO_EXPLAIN_DAILY_TOKEN_LIMIT`                                   | no                                 | Daily BYOK token budget for Explain (default `200000`)                       |
| `GITZMO_RETENTION_DAYS`                                              | no                                 | Retention window for `retention.sweep`                                       |
| `GITZMO_RETENTION_KEEP_SNAPSHOTS`                                    | no                                 | Keep at least N latest code-index snapshots                                  |

### `migrate`

| Variable       | Required | Notes                                           |
| -------------- | -------- | ----------------------------------------------- |
| `DATABASE_URL` | yes      | **Direct/owner** URL: run before web/api/worker |

### VPS / Caddy (`docker-compose.prod.yml`)

| Variable     | Required | Notes                              |
| ------------ | -------- | ---------------------------------- |
| `APP_DOMAIN` | yes      | e.g. `app.gitzmo.dev` → `web:3000` |
| `API_DOMAIN` | yes      | e.g. `api.gitzmo.dev` → `api:8787` |

## GitHub App settings

Configure the GitHub App (or your fork’s app) with:

| Setting      | Value                                        |
| ------------ | -------------------------------------------- |
| Webhook URL  | `https://<api-host>/webhooks/github`         |
| Setup URL    | `https://<web-host>/setup`                   |
| Callback URL | `https://<web-host>/github/connect/callback` |

Enable **Request user authorization (OAuth) during installation**. Connect GitHub uses that GitHub App user token only to confirm the signed-in admin can administer the installation. It does not sign the user into Gitzmo.

Subscribe to: `repository`, `pull_request`, `pull_request_review`, `pull_request_review_comment`, `issue_comment`, `push`, `check_run`, `check_suite`, `workflow_run`. (`installation` / `installation_repositories` are delivered automatically: omit them from the manifest.)

**Repository permissions (AI reviews):** `checks` → **Read and write**, `issues` → **Read and write**, `pull_requests` → **Read and write**. Existing apps created before Milestone 3 must bump `checks` and `issues` to write in the GitHub App settings (see [docs/README.md](./README.md) Milestone 3).

**Sign-in:** Gitzmo uses email and password (Better Auth). The first account on a fresh instance is the owner. Later users register only with a pending organization invitation, or an existing user can set a password via Forgot password (including accounts that previously used GitHub OAuth).

Local defaults without TLS: webhook `http://localhost:8787/webhooks/github`, setup `http://localhost:3000/setup`, callback `http://localhost:3000/github/connect/callback`.

### Private beta allowlist (optional)

Self-hosted instances stay **fully open** unless you set an allowlist. When either `BETA_ALLOWED_GITHUB_LOGINS` or `BETA_ALLOWED_EMAILS` is non-empty:

- Sign-in / sign-up succeed only for allowlisted GitHub logins (case-insensitive) or **verified** emails.
- Non-allowlisted sign-in / sign-up attempts never create a user record; the sign-in page shows “Gitzmo is in private beta”.
- Existing sessions for non-allowlisted users are rejected on authenticated routes.
- Organization invitations cannot bypass the gate (invite create/accept are checked server-side).

`BETA_NOTICE_ENABLED=1` shows an accessible “beta · invite-only” notice on the sign-in page and in the app shell. Hosted beta typically sets:

```bash
BETA_ALLOWED_GITHUB_LOGINS=Salman-js
BETA_NOTICE_ENABLED=1
```

### Troubleshooting

- **`?error=email_not_found` after GitHub sign-in:** The GitHub App is missing Account permissions → Email addresses (Read-only). Add it in the app settings (or recreate from `app-manifest.template.json`), then try again. Users must also have a public/visible email on their GitHub account (or grant the email scope when prompted).
- **`?error=private_beta` after GitHub sign-in:** The private-beta allowlist is enabled and this identity is not listed in `BETA_ALLOWED_GITHUB_LOGINS` / `BETA_ALLOWED_EMAILS`.

## In-app updates

Org **owners** and **admins** see an update-available indicator and **Settings → Updates**. The page shows the baked version/commit, latest main (and latest GitHub release when present), new commit titles with links, last-checked time, and **Check now**.

Update checks use the unauthenticated GitHub API, are cached (default 6 hours), and can be turned off with `GITZMO_UPDATE_CHECK_ENABLED=0`.

### One-click updater (optional)

The web container never mounts the Docker socket. One-click **Update now** (owners only) talks to an optional **updater** sidecar on the Compose network.

Enable:

```bash
# In .env
GITZMO_UPDATER_URL=http://updater:9090
GITZMO_UPDATER_TOKEN=$(openssl rand -base64 32)
# Absolute path of this checkout on the Docker host (not /checkout).
GITZMO_HOST_PROJECT_DIR="$(pwd)"

# Bake the running commit so the UI can compare against GitHub
export GITZMO_GIT_SHA=$(git rev-parse HEAD)
export GITZMO_BUILD_TIME=$(date -u +%Y-%m-%dT%H:%M:%SZ)

docker compose --profile with-updater -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The updater:

1. Authenticates with `Authorization: Bearer <GITZMO_UPDATER_TOKEN>` (no arbitrary command input).
2. Runs a fixed sequence: `git fetch` / checkout / `pull --ff-only` on `GITZMO_GITHUB_REF`.
3. Writes `GITZMO_GIT_SHA` and `GITZMO_BUILD_TIME` into `.env` (those two lines only) so the next image build matches HEAD.
4. Resolves the Compose project name and host working directory from the updater container labels (`com.docker.compose.project`, `com.docker.compose.project.working_dir`), or from `GITZMO_COMPOSE_PROJECT_NAME` / `GITZMO_HOST_PROJECT_DIR`.
5. Confirms the host checkout is mounted at that same path inside the updater, and that `.env` contains the required variables.
6. Runs `docker compose -p … --project-directory <host-dir> -f <host-dir>/… config --quiet` (interpolated secrets are not written to the Updates log), then `up -d --build` for `migrate`, `web`, `api`, and `worker`. The updater image is refreshed last from a helper container so the sidecar is not killed mid-recreate. Respects `GITZMO_COMPOSE_FILES` and `COMPOSE_PROFILES`.
7. Exposes `/status` so the UI can stream progress (including command stderr) until services restart.

Compose must read `.env` and compose files from inside the updater, and bind-mount sources must be host paths the Docker daemon can see. The updater volume is `${GITZMO_HOST_PROJECT_DIR}:${GITZMO_HOST_PROJECT_DIR}` so both of those are true. A relative mount such as `.:/checkout` is not enough.

**Existing `with-updater` installs** need a one-time manual updater rebuild after pulling this fix, because the bind mount and image entrypoint change:

```bash
cd /absolute/path/to/gitzmo
# Add GITZMO_HOST_PROJECT_DIR to .env (absolute host path of this checkout)
git pull --ff-only origin main
docker compose --profile with-updater -f docker-compose.yml -f docker-compose.prod.yml up -d --build updater
```

On macOS with `docker-compose.mac.yml`, use that file instead of `docker-compose.prod.yml`.

**Security tradeoff:** the updater mounts `/var/run/docker.sock` and the Compose project directory. Anyone who can call the updater with the shared secret can rebuild and restart the stack. Keep the token long and random, do not publish updater ports to the host, and only enable `with-updater` when you accept that risk. If the updater is not configured, Settings → Updates shows copyable manual steps for Compose and git-checkout installs instead.

### Manual update (always available)

```bash
cd /opt/gitzmo
git pull --ff-only origin main
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

## Reverse proxy notes

- Terminate TLS at the proxy; forward to `web:3000` and `api:8787` on the Docker network.
- Preserve `Host` and set `X-Forwarded-Proto` / `X-Forwarded-For` (Caddy does this by default).
- Do **not** point the GitHub webhook at the web service - it must hit the API.
- Keep `BETTER_AUTH_URL` / `APP_URL` equal to the public web origin (scheme + host, no path).

Production Caddy example: [deploy-vps.md](./deploy-vps.md).
