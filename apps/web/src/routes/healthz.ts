import { productName } from "@gitzmo/core";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/healthz")({
  server: {
    handlers: {
      GET: () =>
        Response.json({
          ok: true,
          service: "web",
          product: productName,
        }),
    },
  },
});
