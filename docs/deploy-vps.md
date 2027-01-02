# Deploy Gitzmo on a VPS (Docker Compose + Caddy)

Target: one VPS, plain Docker Compose, Caddy for automatic HTTPS, **external Neon Postgres** (no bundled Postgres).

Default domains (override with env):

- `APP_DOMAIN=app.gitzmo.dev` → `web:3000`
- `API_DOMAIN=api.gitzmo.dev` → `api:8787`

## 1. Server prep

1. Create a Ubuntu (22.04+ / 24.04) VPS.
2. Install Docker Engine + Compose plugin: <https://docs.docker.com/engine/install/>
3. Open firewall ports **22**, **80**, and **443** only (e.g. `ufw allow 22,80,443/tcp && ufw enable`).
4. Clone this repo (or copy a release checkout) to the server, e.g. `/opt/gitzmo`.

## 2. DNS

Create **A** (or AAAA) records pointing at the VPS public IP:

| Name                                    | Type | Value      |
| --------------------------------------- | ---- | ---------- |
| `app.gitzmo.dev` (or your `APP_DOMAIN`) | A    | `<VPS_IP>` |
| `api.gitzmo.dev` (or your `API_DOMAIN`) | A    | `<VPS_IP>` |

Wait until DNS resolves before expecting Caddy certificates.

## 3. Environment

```bash
cd /opt/gitzmo
cp .env.example .env
chmod 600 .env
```

Set at least:

```bash
NODE_ENV=production
DATABASE_URL=postgres://...  # Neon direct/owner URL for migrations
# DATABASE_APP_URL=...       # optional gitzmo_app runtime URL

BETTER_AUTH_SECRET=          # openssl rand -base64 32
BETTER_AUTH_URL=https://app.gitzmo.dev
APP_URL=https://app.gitzmo.dev
API_URL=https://api.gitzmo.dev

APP_DOMAIN=app.gitzmo.dev
API_DOMAIN=api.gitzmo.dev

# Email/password sign-in (Better Auth). GitHub App below is for repo access.
# Client id/secret are required for Connect GitHub ownership checks, not for login.
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_APP_ID=
GITHUB_APP_SLUG=gitzmo-bot
GITHUB_APP_PRIVATE_KEY=      # PEM; \n escapes OK
GITHUB_WEBHOOK_SECRET=

GITZMO_KEK=                  # openssl rand -base64 32
GITZMO_KEK_ID=prod-1

# Optional hosted private beta (omit for open self-host):
# BETA_ALLOWED_GITHUB_LOGINS=Salman-js
# BETA_ALLOWED_EMAILS=
# BETA_NOTICE_ENABLED=1
```

Do **not** enable the `with-postgres` profile on the VPS.

Update the GitHub App (repo access / webhooks; user login is email/password):

- Webhook URL: `https://api.gitzmo.dev/webhooks/github`
- Setup URL: `https://app.gitzmo.dev/setup`
- Callback URL: `https://app.gitzmo.dev/github/connect/callback`
- Enable Request user authorization (OAuth) during installation

## 4. Build and start

Building on the server is fine (prebuilt pulls can come later):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

`migrate` runs once to completion against `DATABASE_URL`, then `web` / `api` / `worker` start. Caddy publishes 80/443 and obtains certificates for `APP_DOMAIN` and `API_DOMAIN`.

Check:

```bash
curl -fsS https://api.gitzmo.dev/healthz
curl -fsS https://app.gitzmo.dev/healthz
```

## 5. Migrations

Compose already runs the `migrate` one-shot on `up`. To re-run after pulling schema changes:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm migrate
```

Always migrate with the **direct/owner** `DATABASE_URL` (not a restricted app role).

## 6. Updating

Manual:

```bash
cd /opt/gitzmo
git pull --ff-only origin main
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Optional in-app updates (Settings → Updates): bake `GITZMO_GIT_SHA` / `GITZMO_VERSION` at build time, set `GITZMO_UPDATER_URL` + `GITZMO_UPDATER_TOKEN`, and start with `--profile with-updater`. See [self-hosting.md](./self-hosting.md#in-app-updates) for the Docker socket security tradeoff.

## 7. Logs

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f --tail=200
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f api worker
```

## Layout reminder

| Public host           | Upstream   |
| --------------------- | ---------- |
| `https://$APP_DOMAIN` | `web:3000` |
| `https://$API_DOMAIN` | `api:8787` |

Caddyfile: `docker/Caddyfile`. See [self-hosting.md](./self-hosting.md) for per-service env and GitHub App details.
