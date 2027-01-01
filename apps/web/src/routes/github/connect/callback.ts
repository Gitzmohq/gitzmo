import { createFileRoute } from "@tanstack/react-router";
import { handleGithubConnectCallback } from "#/lib/github-connect.server";

export const Route = createFileRoute("/github/connect/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => handleGithubConnectCallback(request),
    },
  },
});
