# Multi-mode production image: SERVICE=web|api|worker|migrate|all
# Build with turbo prune for a smaller install graph.
ARG NODE_VERSION=22.12.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
# git + ca-certificates: required for bare blobless clones in the code indexer.
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/*
# Install pnpm via npm to avoid stale corepack signature keys in the base image.
RUN npm install -g pnpm@10.33.4 turbo@2.11.14

FROM base AS pruner
COPY . .
RUN turbo prune @gitzmo/web @gitzmo/api @gitzmo/worker --docker

FROM base AS installer
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=pruner /app/out/pnpm-workspace.yaml ./pnpm-workspace.yaml
RUN pnpm install --frozen-lockfile
COPY --from=pruner /app/out/full/ .
COPY turbo.json tsconfig.base.json ./
# Web emits SSR server under apps/web/dist; api/worker typecheck via build scripts.
RUN pnpm --filter @gitzmo/web... build \
 && pnpm --filter @gitzmo/api build \
 && pnpm --filter @gitzmo/worker build \
 && pnpm --filter @gitzmo/db build

FROM base AS runtime
ARG GITZMO_VERSION=0.0.0
ARG GITZMO_GIT_SHA=unknown
ARG GITZMO_BUILD_TIME=
ENV NODE_ENV=production
ENV SERVICE=all
ENV GITZMO_VERSION=$GITZMO_VERSION
ENV GITZMO_GIT_SHA=$GITZMO_GIT_SHA
ENV GITZMO_BUILD_TIME=$GITZMO_BUILD_TIME
LABEL org.opencontainers.image.title="Gitzmo" \
      org.opencontainers.image.version=$GITZMO_VERSION \
      org.opencontainers.image.revision=$GITZMO_GIT_SHA
WORKDIR /app

# Non-root: node user (uid 1000) ships with the official image.
COPY --from=installer --chown=node:node /app /app
COPY --chown=node:node docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

USER node
EXPOSE 3000 8787
# Per-service HTTP healthchecks live in docker-compose (web/api). Worker has no HTTP port.

ENTRYPOINT ["/entrypoint.sh"]
