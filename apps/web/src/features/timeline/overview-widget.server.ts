import { forOrg, withOrgRls } from "@gitzmo/db";
import { pullRequest, repo } from "@gitzmo/db/schema";
import { and, desc, gte, isNotNull } from "drizzle-orm";
import { getDb } from "#/lib/db.server";
import type { TimelineOverviewData } from "./overview-widget";

function parseLabels(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((label): label is string => typeof label === "string" && Boolean(label));
  } catch {
    return [];
  }
}

/** Server-side data loader referenced by `@gitzmo/features` codegen. */
export async function loadTimelineOverviewData(orgId: string): Promise<TimelineOverviewData> {
  const db = getDb();
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  return withOrgRls(db, orgId, async (tx) => {
    const [repos, merged] = await Promise.all([
      tx.select({ id: repo.id, fullName: repo.fullName }).from(repo).where(forOrg(repo, orgId)),
      tx
        .select({
          id: pullRequest.id,
          number: pullRequest.number,
          title: pullRequest.title,
          repoId: pullRequest.repoId,
          authorLogin: pullRequest.authorLogin,
          mergedAt: pullRequest.mergedAt,
          labelsJson: pullRequest.labelsJson,
        })
        .from(pullRequest)
        .where(
          and(
            forOrg(pullRequest, orgId),
            isNotNull(pullRequest.mergedAt),
            gte(pullRequest.mergedAt, since),
          ),
        )
        .orderBy(desc(pullRequest.mergedAt))
        .limit(5),
    ]);

    const repoNameById = new Map(repos.map((row) => [row.id, row.fullName]));
    return {
      items: merged.map((row) => ({
        id: row.id,
        number: row.number,
        title: row.title,
        repoId: row.repoId,
        repoFullName: repoNameById.get(row.repoId) ?? row.repoId,
        authorLogin: row.authorLogin,
        mergedAt:
          row.mergedAt instanceof Date
            ? row.mergedAt.toISOString()
            : row.mergedAt
              ? String(row.mergedAt)
              : new Date(0).toISOString(),
        labels: parseLabels(row.labelsJson).slice(0, 3),
      })),
    };
  });
}
