import { createFileRoute } from "@tanstack/react-router";
import { handleGithubSetupRequest } from "#/lib/github-connect.server";

export const Route = createFileRoute("/setup")({
  server: {
    handlers: {
      GET: async ({ request }) => handleGithubSetupRequest(request),
    },
  },
});
