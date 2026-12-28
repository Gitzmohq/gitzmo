import { getBugsJsonExample } from "@gitzmo/bug-detection/agent-docs";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/bugs.json")({
  server: {
    handlers: {
      GET: () =>
        new Response(getBugsJsonExample(), {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=300",
          },
        }),
    },
  },
});
