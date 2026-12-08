import { createId } from "@gitzmo/core";
import { createDb } from "@gitzmo/db";
import { githubInstallation, organization, pullRequest, repo } from "@gitzmo/db/schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fixturePr from "./fixtures/pull_request.opened.json";
import { handleGithubWebhookEvent } from "./handlers";

const databaseUrl = process.env.DATABASE_URL;

describe.runIf(Boolean(databaseUrl))("webhook handlers", () => {
  const db = createDb(databaseUrl!, { max: 1, connect_timeout: 10 });
  const orgId = createId("org");
  const installationRowId = createId("ghinst");
  const installationId = "424242";

  beforeAll(async () => {
    await db.insert(organization).values({
      id: orgId,
      name: "Handler Org",
      slug: `handler-${orgId.slice(-6)}`,
      createdAt: new Date(),
    });
    await db.insert(githubInstallation).values({
      id: installationRowId,
      orgId,
      installationId,
      accountLogin: "acme",
      accountType: "Organization",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  afterAll(async () => {
    await db.delete(pullRequest).where(eq(pullRequest.orgId, orgId));
    await db.delete(repo).where(eq(repo.orgId, orgId));
    await db.delete(githubInstallation).where(eq(githubInstallation.orgId, orgId));
    await db.delete(organization).where(eq(organization.id, orgId));
  });

  it("upserts a pull request from fixture payload", async () => {
    const payload = structuredClone(fixturePr) as any;
    payload.installation.id = Number(installationId);
    payload.repository.id = 555;
    payload.pull_request.id = 777;
    payload.pull_request.number = 12;

    const result = await handleGithubWebhookEvent(
      { db },
      { event: "pull_request", action: "opened", payload },
    );
    expect(result).toMatchObject({ ok: true });

    const rows = await db.select().from(pullRequest).where(eq(pullRequest.orgId, orgId));
    expect(rows.some((row) => row.number === 12 && row.title.includes("Fixture"))).toBe(true);
  });
});
