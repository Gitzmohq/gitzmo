# Sidecar that can pull main and rebuild the Compose stack.
# Mount the Docker socket and the host checkout; do not give this to web/api/worker.
FROM docker:27-cli

RUN apk add --no-cache nodejs git

WORKDIR /updater
COPY docker/updater/server.mjs /updater/server.mjs

ENV PORT=9090
ENV GITZMO_COMPOSE_PROJECT_DIR=/checkout
EXPOSE 9090

CMD ["node", "/updater/server.mjs"]
