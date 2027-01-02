# Sidecar that can pull main and rebuild the Compose stack.
# Mount the Docker socket and the host checkout; do not give this to web/api/worker.
FROM docker:27-cli

RUN apk add --no-cache nodejs git

WORKDIR /updater
COPY docker/updater/lib.mjs /updater/lib.mjs
COPY docker/updater/server.mjs /updater/server.mjs

ENV PORT=9090
ENV GITZMO_COMPOSE_PROJECT_DIR=/checkout
EXPOSE 9090

# docker:*-cli defaults to an entrypoint that treats argv0 as a docker subcommand.
# Replace it so the container runs the Node server directly.
ENTRYPOINT ["node", "/updater/server.mjs"]
