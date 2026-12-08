import { createId } from "@gitzmo/core";
import { webhookDelivery } from "@gitzmo/db/schema";
import {
  isSupportedWebhookEvent,
  processWebhookDelivery,
  verifyGithubWebhookSignature,
} from "@gitzmo/github";
import { enqueueJob } from "@gitzmo/jobs";
import { createConsoleLogger } from "@gitzmo/observability";
import { eq } from "drizzle-orm";
import type { Context } from "hono";

const log = createConsoleLogger("api.webhooks.github");

export type GithubWebhookDeps = {
  db: any;
  webhookSecret: string;
  /** Process immediately after enqueue (CI / single-process mode). */
  processInline?: boolean;
};

export function createGithubWebhookHandler(deps: GithubWebhookDeps) {
  return async (c: Context) => {
    const rawBody = await c.req.text();
    const signature = c.req.header("x-hub-signature-256");
    const deliveryId = c.req.header("x-github-delivery");
    const event = c.req.header("x-github-event");

    if (!deliveryId || !event) {
      return c.json({ error: "missing delivery or event header" }, 400);
    }

    if (
      !verifyGithubWebhookSignature({
        rawBody,
        signatureHeader: signature,
        secret: deps.webhookSecret,
      })
    ) {
      log.warn("webhook signature rejected", { deliveryId, event });
      return c.json({ error: "invalid signature" }, 401);
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return c.json({ error: "invalid json" }, 400);
    }

    const existing = await deps.db
      .select({ id: webhookDelivery.id })
      .from(webhookDelivery)
      .where(eq(webhookDelivery.deliveryId, deliveryId))
      .limit(1);
    if (existing[0]) {
      return c.json({ accepted: true, duplicate: true }, 202);
    }

    const id = createId("whdel");
    const action = typeof payload?.action === "string" ? payload.action : null;
    const installationId =
      payload?.installation?.id != null ? String(payload.installation.id) : null;

    try {
      await deps.db.insert(webhookDelivery).values({
        id,
        deliveryId,
        event,
        action,
        installationId,
        orgId: null,
        payload: rawBody,
        status: "queued",
        attempts: 0,
        createdAt: new Date(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("webhook_delivery_delivery_id") || message.includes("unique")) {
        return c.json({ accepted: true, duplicate: true }, 202);
      }
      throw error;
    }

    await enqueueJob(deps.db, {
      name: "webhook.ingest",
      payload: { deliveryId },
      orgId: null,
    });

    log.info("webhook accepted", {
      deliveryId,
      event,
      action,
      supported: isSupportedWebhookEvent(event),
    });

    if (deps.processInline) {
      await processWebhookDelivery(deps.db, deliveryId);
    }

    return c.json({ accepted: true }, 202);
  };
}
