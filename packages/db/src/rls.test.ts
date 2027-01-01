import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, withOrgRls } from "./client";
import {
  bugDetection,
  githubInstallation,
  notification,
  organization,
  prThreadComment,
  pullRequest,
  repo,
  user,
} from "./schema";

const databaseUrl = process.env.DATABASE_URL;

function id(prefix: string) {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

describe.runIf(Boolean(databaseUrl))("org RLS isolation", () => {
  const db = createDb(databaseUrl!, { max: 1, connect_timeout: 10 });
  const orgA = id("org");
  const orgB = id("org");

  beforeAll(async () => {
    await db.insert(organization).values([
      { id: orgA, name: "Org A", slug: `org-a-${orgA.slice(-6)}`, createdAt: new Date() },
      { id: orgB, name: "Org B", slug: `org-b-${orgB.slice(-6)}`, createdAt: new Date() },
    ]);

    await db.insert(githubInstallation).values([
      {
        id: id("ghinst"),
        orgId: orgA,
        installationId: `100-${orgA.slice(-4)}`,
        accountLogin: "org-a",
        accountType: "Organization",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: id("ghinst"),
        orgId: orgB,
        installationId: `200-${orgB.slice(-4)}`,
        accountLogin: "org-b",
        accountType: "Organization",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  });

  afterAll(async () => {
    await db.execute(sql`delete from github_installation where org_id in (${orgA}, ${orgB})`);
    await db.execute(sql`delete from organization where id in (${orgA}, ${orgB})`);
  });

  it("does not leak installations across orgs under gitzmo_app", async () => {
    const aRows = await withOrgRls(db, orgA, async (tx) => tx.select().from(githubInstallation));
    const bRows = await withOrgRls(db, orgB, async (tx) => tx.select().from(githubInstallation));

    expect(aRows.every((row) => row.orgId === orgA)).toBe(true);
    expect(bRows.every((row) => row.orgId === orgB)).toBe(true);
    expect(aRows.some((row) => row.orgId === orgB)).toBe(false);
    expect(bRows.some((row) => row.orgId === orgA)).toBe(false);
  });

  it("blocks cross-tenant repo inserts", async () => {
    await expect(
      withOrgRls(db, orgA, async (tx) => {
        await tx.insert(repo).values({
          id: id("repo"),
          orgId: orgB,
          githubId: "999",
          fullName: "nope/nope",
          defaultBranch: "main",
          enabled: true,
          private: false,
          syncStatus: "idle",
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }),
    ).rejects.toThrow();
  });

  it("isolates bug_detection rows across orgs", async () => {
    const repoA = id("repo");
    const repoB = id("repo");
    const now = new Date();

    await db.insert(repo).values([
      {
        id: repoA,
        orgId: orgA,
        githubId: `gh-${repoA.slice(-6)}`,
        fullName: `org-a/${repoA.slice(-4)}`,
        defaultBranch: "main",
        enabled: true,
        private: false,
        syncStatus: "idle",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: repoB,
        orgId: orgB,
        githubId: `gh-${repoB.slice(-6)}`,
        fullName: `org-b/${repoB.slice(-4)}`,
        defaultBranch: "main",
        enabled: true,
        private: false,
        syncStatus: "idle",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const bugA = id("bug");
    const bugB = id("bug");
    const finding = {
      title: "Test finding",
      summary: "RLS isolation fixture",
      category: "logic_error",
      language: "typescript",
      severity: "medium",
      confidence: 80,
      filePath: "src/a.ts",
      startLine: 1,
      endLine: 2,
      ruleSource: "tests",
      triggerTrace: "1) Call entry. 2) Observe bad state.",
      reproduction: "pnpm test",
      suggestedPatch: null,
      status: "open",
      verifier: "gitzmo-graph-ai",
      commitSha: null,
      branch: null,
      pullRequestId: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    await withOrgRls(db, orgA, async (tx) => {
      await tx.insert(bugDetection).values({
        id: bugA,
        orgId: orgA,
        repoId: repoA,
        slug: "org-a-bug",
        ...finding,
      });
    });
    await withOrgRls(db, orgB, async (tx) => {
      await tx.insert(bugDetection).values({
        id: bugB,
        orgId: orgB,
        repoId: repoB,
        slug: "org-b-bug",
        ...finding,
      });
    });

    const aRows = await withOrgRls(db, orgA, async (tx) => tx.select().from(bugDetection));
    const bRows = await withOrgRls(db, orgB, async (tx) => tx.select().from(bugDetection));

    expect(aRows.every((row) => row.orgId === orgA)).toBe(true);
    expect(bRows.every((row) => row.orgId === orgB)).toBe(true);
    expect(aRows.some((row) => row.id === bugB)).toBe(false);
    expect(bRows.some((row) => row.id === bugA)).toBe(false);

    await expect(
      withOrgRls(db, orgA, async (tx) => {
        await tx.insert(bugDetection).values({
          id: id("bug"),
          orgId: orgB,
          repoId: repoB,
          slug: "cross-tenant",
          ...finding,
        });
      }),
    ).rejects.toThrow();

    await db.execute(sql`delete from bug_detection where id in (${bugA}, ${bugB})`);
    await db.execute(sql`delete from repo where id in (${repoA}, ${repoB})`);
  });

  it("isolates pr_thread_comment and notification rows across orgs", async () => {
    const repoA = id("repo");
    const repoB = id("repo");
    const userA = id("user");
    const userB = id("user");
    const now = new Date();

    await db.insert(user).values([
      {
        id: userA,
        name: "Ada",
        email: `${userA}@example.com`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: userB,
        name: "Grace",
        email: `${userB}@example.com`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db.insert(repo).values([
      {
        id: repoA,
        orgId: orgA,
        githubId: `gh-${repoA.slice(-6)}`,
        fullName: `org-a/${repoA.slice(-4)}`,
        defaultBranch: "main",
        enabled: true,
        private: false,
        syncStatus: "idle",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: repoB,
        orgId: orgB,
        githubId: `gh-${repoB.slice(-6)}`,
        fullName: `org-b/${repoB.slice(-4)}`,
        defaultBranch: "main",
        enabled: true,
        private: false,
        syncStatus: "idle",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const prA = id("pr");
    const prB = id("pr");
    await db.insert(pullRequest).values([
      {
        id: prA,
        orgId: orgA,
        repoId: repoA,
        githubId: `ghpr-${prA.slice(-6)}`,
        number: 1,
        title: "A",
        state: "open",
        draft: false,
        labelsJson: "[]",
        checksStatus: "unknown",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: prB,
        orgId: orgB,
        repoId: repoB,
        githubId: `ghpr-${prB.slice(-6)}`,
        number: 1,
        title: "B",
        state: "open",
        draft: false,
        labelsJson: "[]",
        checksStatus: "unknown",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const commentA = id("prtc");
    const commentB = id("prtc");
    const ntfA = id("ntf");
    const ntfB = id("ntf");

    await withOrgRls(db, orgA, async (tx) => {
      await tx.insert(prThreadComment).values({
        id: commentA,
        orgId: orgA,
        repoId: repoA,
        pullRequestId: prA,
        parentId: null,
        authorUserId: userA,
        body: "hello a",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
      await tx.insert(notification).values({
        id: ntfA,
        orgId: orgA,
        userId: userA,
        actorUserId: userA,
        type: "pr_mention",
        title: "Mention A",
        body: "body a",
        href: null,
        pullRequestId: prA,
        commentId: commentA,
        readAt: null,
        createdAt: now,
      });
    });

    await withOrgRls(db, orgB, async (tx) => {
      await tx.insert(prThreadComment).values({
        id: commentB,
        orgId: orgB,
        repoId: repoB,
        pullRequestId: prB,
        parentId: null,
        authorUserId: userB,
        body: "hello b",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
      await tx.insert(notification).values({
        id: ntfB,
        orgId: orgB,
        userId: userB,
        actorUserId: userB,
        type: "pr_mention",
        title: "Mention B",
        body: "body b",
        href: null,
        pullRequestId: prB,
        commentId: commentB,
        readAt: null,
        createdAt: now,
      });
    });

    const aComments = await withOrgRls(db, orgA, async (tx) => tx.select().from(prThreadComment));
    const bComments = await withOrgRls(db, orgB, async (tx) => tx.select().from(prThreadComment));
    const aNotes = await withOrgRls(db, orgA, async (tx) => tx.select().from(notification));
    const bNotes = await withOrgRls(db, orgB, async (tx) => tx.select().from(notification));

    expect(aComments.some((row) => row.id === commentB)).toBe(false);
    expect(bComments.some((row) => row.id === commentA)).toBe(false);
    expect(aNotes.some((row) => row.id === ntfB)).toBe(false);
    expect(bNotes.some((row) => row.id === ntfA)).toBe(false);

    await expect(
      withOrgRls(db, orgA, async (tx) => {
        await tx.insert(prThreadComment).values({
          id: id("prtc"),
          orgId: orgB,
          repoId: repoB,
          pullRequestId: prB,
          parentId: null,
          authorUserId: userB,
          body: "cross",
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        });
      }),
    ).rejects.toThrow();

    await db.execute(sql`delete from notification where id in (${ntfA}, ${ntfB})`);
    await db.execute(sql`delete from pr_thread_comment where id in (${commentA}, ${commentB})`);
    await db.execute(sql`delete from pull_request where id in (${prA}, ${prB})`);
    await db.execute(sql`delete from repo where id in (${repoA}, ${repoB})`);
    await db.execute(sql`delete from "user" where id in (${userA}, ${userB})`);
  });
});
