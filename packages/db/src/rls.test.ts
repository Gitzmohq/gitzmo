import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, withOrgRls } from "./client";
import { githubInstallation, organization, repo } from "./schema";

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
});
