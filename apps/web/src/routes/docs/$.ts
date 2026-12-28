import { getAgentDoc, isAgentDocPath } from "@gitzmo/bug-detection/agent-docs";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/docs/$")({
  server: {
    handlers: {
      GET: ({ params }) => {
        const path = params._splat ?? "";
        if (!isAgentDocPath(path)) {
          return new Response("Not found", {
            status: 404,
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }
        return new Response(getAgentDoc(path), {
          status: 200,
          headers: {
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "public, max-age=300",
          },
        });
      },
    },
  },
});
