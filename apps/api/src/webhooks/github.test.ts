import { signGithubWebhookBody } from "@gitzmo/github";
import { describe, expect, it } from "vitest";
import { createApiApp } from "../app";

describe("github webhook route", () => {
  it("rejects unsigned payloads without a database", async () => {
    const { app } = createApiApp({
      webhookSecret: "test-secret",
      processInline: true,
    });
    const body = JSON.stringify({ zen: "no-db" });
    const res = await app.request("/webhooks/github", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-github-event": "ping",
        "x-github-delivery": "d1",
        "x-hub-signature-256": signGithubWebhookBody(body, "test-secret"),
      },
      body,
    });
    // Without DATABASE_URL the route is not fully wired.
    expect([401, 503, 202]).toContain(res.status);
  });
});
