import { githubInstallation, webhookDelivery } from "@gitzmo/db/schema";
import { createConsoleLogger } from "@gitzmo/observability";
import { eq } from "drizzle-orm";
import { handleGithubWebhookEvent } from "./handlers";

const log = createConsoleLogger("github.webhook");

export async function processWebhookDelivery(
  db: any,
  deliveryId: string,
  options?: { appSlug?: string },
) {
  const rows = await db
    .select()
    .from(webhookDelivery)
    .where(eq(webhookDelivery.deliveryId, deliveryId))
    .limit(1);
  const delivery = rows[0];
  if (!delivery) return { ok: false as const, error: "missing delivery" };
  if (delivery.status === "processed") return { ok: true as const, duplicate: true };

  await db
    .update(webhookDelivery)
    .set({ status: "processing", attempts: (delivery.attempts ?? 0) + 1 })
    .where(eq(webhookDelivery.id, delivery.id));

  try {
    if (!delivery.payload) {
      throw new Error("delivery payload missing");
    }
    const payload = JSON.parse(delivery.payload);
    const result = await handleGithubWebhookEvent(
      { db, appSlug: options?.appSlug },
      { event: delivery.event, action: delivery.action, payload },
    );

    let resolvedOrgId: string | null = delivery.orgId ?? null;
    if (!resolvedOrgId && payload?.installation?.id != null) {
      const inst = await db
        .select()
        .from(githubInstallation)
        .where(eq(githubInstallation.installationId, String(payload.installation.id)))
        .limit(1);
      resolvedOrgId = inst[0]?.orgId ?? null;
    }

    await db
      .update(webhookDelivery)
      .set({
        status: "processed",
        processedAt: new Date(),
        orgId: resolvedOrgId,
        lastError: null,
        payload: null,
      })
      .where(eq(webhookDelivery.id, delivery.id));

    return { ok: true as const, result };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(webhookDelivery)
      .set({
        status: "failed",
        lastError: message.slice(0, 2000),
      })
      .where(eq(webhookDelivery.id, delivery.id));
    log.error("webhook processing failed", { deliveryId, error: message });
    return { ok: false as const, error: message };
  }
}
