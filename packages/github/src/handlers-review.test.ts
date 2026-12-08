import { createId } from "@gitzmo/core";
import { createDb } from "@gitzmo/db";
import { githubInstallation, jobQueue, organization, pullRequest, repo } from "@gitzmo/db/schema";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fixturePr from "./fixtures/pull_request.opened.json";
import { handleGithubWebhookEvent } from "./handlers";

const databaseUrl = process.env.DATABASE_URL;

describe.runIf(Boolean(databaseUrl))("review enqueue from webhooks", () => {
  const db = createDb(databaseUrl!, { max: 1, connect_timeout: 10 });
  const orgId = createId("org");
  const installationRowId = createId("ghinst");
  const installationId = "424243";

  beforeAll(async () => {
    await db.insert(organization).values({
      id: orgId,
      name: "Review Org",
      slug: `review-${orgId.slice(-6)}`,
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
    await db.delete(jobQueue).where(eq(jobQueue.orgId, orgId));
    await db.delete(pullRequest).where(eq(pullRequest.orgId, orgId));
    await db.delete(repo).where(eq(repo.orgId, orgId));
    await db.delete(githubInstallation).where(eq(githubInstallation.orgId, orgId));
    await db.delete(organization).where(eq(organization.id, orgId));
  });

  it("enqueues review.run on pull_request opened", async () => {
    const payload = structuredClone(fixturePr) as any;
    payload.installation.id = Number(installationId);
    payload.repository.id = 556;
    payload.pull_request.id = 778;
    payload.pull_request.number = 13;
    payload.pull_request.head.sha = "deadbeefcafebabe01";

    const result = await handleGithubWebhookEvent(
      { db, appSlug: "gitzmo-bot" },
      { event: "pull_request", action: "opened", payload },
    );
    expect(result).toMatchObject({ ok: true });

    const jobs = await db
      .select()
      .from(jobQueue)
      .where(and(eq(jobQueue.orgId, orgId), eq(jobQueue.name, "review.run")));
    expect(jobs.length).toBeGreaterThan(0);
    const body = JSON.parse(jobs[0]!.payload);
    expect(body.pullNumber).toBe(13);
    expect(body.headSha).toBe("deadbeefcafebabe01");
    expect(body.trigger).toBe("webhook");
  });

  it("enqueues review.run on @slug review mention", async () => {
    const repos = await db.select().from(repo).where(eq(repo.orgId, orgId)).limit(1);
    const repoRow = repos[0]!;
    const prs = await db
      .select()
      .from(pullRequest)
      .where(and(eq(pullRequest.orgId, orgId), eq(pullRequest.number, 13)))
      .limit(1);

    await db
      .delete(jobQueue)
      .where(and(eq(jobQueue.orgId, orgId), eq(jobQueue.name, "review.run")));

    const result = await handleGithubWebhookEvent(
      { db, appSlug: "gitzmo-review" },
      {
        event: "issue_comment",
        action: "created",
        payload: {
          action: "created",
          installation: { id: Number(installationId) },
          repository: {
            id: Number(repoRow.githubId),
            full_name: repoRow.fullName,
            name: repoRow.name,
            private: false,
            default_branch: "main",
            html_url: repoRow.htmlUrl,
          },
          issue: {
            number: 13,
            pull_request: { url: "https://api.github.com/repos/acme/demo/pulls/13" },
          },
          comment: {
            id: 999001,
            body: "@gitzmo-review review please",
            user: { login: "octocat", type: "User" },
            created_at: "2026-01-02T00:00:00Z",
            updated_at: "2026-01-02T00:00:00Z",
            html_url: "https://github.com/acme/demo/pull/13#issuecomment-1",
          },
        },
      },
    );
    expect(result).toMatchObject({ ok: true });
    expect(prs[0]?.headSha).toBeTruthy();

    const jobs = await db
      .select()
      .from(jobQueue)
      .where(and(eq(jobQueue.orgId, orgId), eq(jobQueue.name, "review.run")));
    expect(jobs).toHaveLength(1);
    expect(JSON.parse(jobs[0]!.payload).trigger).toBe("mention");
  });
});
