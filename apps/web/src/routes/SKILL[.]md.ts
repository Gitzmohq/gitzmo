import { getSkillMd } from "@gitzmo/bug-detection/agent-docs";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/SKILL.md")({
  server: {
    handlers: {
      GET: () =>
        new Response(getSkillMd(), {
          status: 200,
          headers: {
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "public, max-age=300",
          },
        }),
    },
  },
});
