import { getInstanceVersion, productName } from "@gitzmo/core";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/healthz")({
  server: {
    handlers: {
      GET: () => {
        const version = getInstanceVersion();
        return Response.json({
          ok: true,
          service: "web",
          product: productName,
          version: version.version,
          gitSha: version.gitShaShort,
        });
      },
    },
  },
});
