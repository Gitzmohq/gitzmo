import { computeBugStats, listBugDetections } from "@gitzmo/bug-detection";
import { forOrg, withOrgRls } from "@gitzmo/db";
import { repo } from "@gitzmo/db/schema";
import { and, desc, isNotNull } from "drizzle-orm";
import { getDb } from "#/lib/db.server";
import type { BugsOverviewData } from "./overview-widget";

function topEntries(
  counts: Record<string, number>,
  limit = 4,
): Array<{ name: string; count: number }> {
  return Object.entries(counts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Server-side data loader referenced by `@gitzmo/features` codegen. */
export async function loadBugsOverviewData(orgId: string): Promise<BugsOverviewData> {
  const db = getDb();

  try {
    const [rows, lastScanRows] = await Promise.all([
      listBugDetections(db, { orgId, limit: 5_000 }),
      withOrgRls(db, orgId, async (tx) =>
        tx
          .select({ lastBugScanAt: repo.lastBugScanAt })
          .from(repo)
          .where(and(forOrg(repo, orgId), isNotNull(repo.lastBugScanAt)))
          .orderBy(desc(repo.lastBugScanAt))
          .limit(1),
      ),
    ]);

    const stats = computeBugStats(rows);

    return {
      openCritical: stats.openCritical,
      openHigh: stats.openHigh,
      confirmed: stats.confirmed,
      fixed: stats.fixed,
      open: stats.open,
      total: stats.total,
      topLanguages: topEntries(stats.byLanguage),
      topVerifiers: topEntries(stats.byVerifier),
      lastScanAt: lastScanRows[0]?.lastBugScanAt?.toISOString() ?? null,
    };
  } catch (error) {
    return {
      openCritical: 0,
      openHigh: 0,
      confirmed: 0,
      fixed: 0,
      open: 0,
      total: 0,
      topLanguages: [],
      topVerifiers: [],
      lastScanAt: null,
      error: error instanceof Error ? error.message : "Failed to load bug metrics",
    };
  }
}
