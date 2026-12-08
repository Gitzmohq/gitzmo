/**
 * CI smoke: migrate already applied; boot API and POST a signed fixture webhook.
 */
import { signGithubWebhookBody } from "@gitzmo/github";
import { createApiApp } from "./app";

const databaseUrl = process.env.DATABASE_URL;
const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET ?? "ci-webhook-secret-for-tests";

if (!databaseUrl) {
  console.error("DATABASE_URL is required for webhook boot check");
  process.exit(1);
}

process.env.GITHUB_WEBHOOK_SECRET = webhookSecret;
process.env.GITZMO_WEBHOOK_INLINE = "1";

const { app } = createApiApp({
  databaseUrl,
  webhookSecret,
  processInline: true,
});

const body = JSON.stringify({
  action: "created",
  zen: "responsive is better than fast",
  installation: {
    id: 1,
    account: { login: "ci-bot", id: 1, type: "Organization" },
  },
});
const deliveryId = `ci-delivery-${Date.now()}`;
const signature = signGithubWebhookBody(body, webhookSecret);

const response = await app.request("/webhooks/github", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-github-event": "installation",
    "x-github-delivery": deliveryId,
    "x-hub-signature-256": signature,
  },
  body,
});

const text = await response.text();
if (response.status !== 202) {
  console.error(`webhook boot failed: ${response.status}\n${text}`);
  process.exit(1);
}

const replay = await app.request("/webhooks/github", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-github-event": "installation",
    "x-github-delivery": deliveryId,
    "x-hub-signature-256": signature,
  },
  body,
});
const replayJson = (await replay.json()) as { duplicate?: boolean };
if (replay.status !== 202 || !replayJson.duplicate) {
  console.error(`webhook replay dedupe failed: ${replay.status}`);
  process.exit(1);
}

const bad = await app.request("/webhooks/github", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-github-event": "installation",
    "x-github-delivery": `${deliveryId}-bad`,
    "x-hub-signature-256":
      "sha256=0000000000000000000000000000000000000000000000000000000000000000",
  },
  body,
});
if (bad.status !== 401) {
  console.error(`expected 401 for bad signature, got ${bad.status}`);
  process.exit(1);
}

console.info("api webhook boot check ok");
process.exit(0);
