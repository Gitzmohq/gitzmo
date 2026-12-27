import { type Database, forOrg, pullRequest, repo, withOrgRls } from "@gitzmo/db";
import { and, desc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import {
  groupMergedPrs,
  type MergedPullRequest,
  matchesTimelineFilters,
  parseTimelineFilters,
  summarizeTimeline,
  type TimelineFilters,
  type TimelineGroup,
  type TimelineSummary,
  toUtcDate,
} from "./query";

export type TimelineQueryResult = {
  items: MergedPullRequest[];
  groups: TimelineGroup[];
  summary: TimelineSummary;
};

function parseBound(value: string | undefined, endOfDay: boolean): Date | undefined {
  if (!value) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date bound: ${value}`);
  }
  return parsed;
}

/**
 * Load merged pull requests for one organization.
 * Tenant isolation uses withOrgRls plus forOrg on every table read.
 */
export async function loadMergedPullRequests(
  db: Database,
  filters: TimelineFilters,
): Promise<MergedPullRequest[]> {
  const parsed = parseTimelineFilters(filters);
  const from = parseBound(parsed.from, false);
  const to = parseBound(parsed.to, true);

  const rows = await withOrgRls(db, parsed.orgId, async (tx) => {
    const conditions = [forOrg(pullRequest, parsed.orgId), isNotNull(pullRequest.mergedAt)];
    if (parsed.repoId) conditions.push(eq(pullRequest.repoId, parsed.repoId));
    if (parsed.authorLogin) {
      conditions.push(sql`lower(${pullRequest.authorLogin}) = ${parsed.authorLogin.toLowerCase()}`);
    }
    if (from) conditions.push(gte(pullRequest.mergedAt, from));
    if (to) conditions.push(lte(pullRequest.mergedAt, to));

    return tx
      .select({
        id: pullRequest.id,
        number: pullRequest.number,
        title: pullRequest.title,
        mergedAt: pullRequest.mergedAt,
        authorLogin: pullRequest.authorLogin,
        repoId: pullRequest.repoId,
        repoFullName: repo.fullName,
        htmlUrl: pullRequest.htmlUrl,
        labelsJson: pullRequest.labelsJson,
      })
      .from(pullRequest)
      .innerJoin(repo, and(eq(pullRequest.repoId, repo.id), forOrg(repo, parsed.orgId)))
      .where(and(...conditions))
      .orderBy(desc(pullRequest.mergedAt));
  });

  const items: MergedPullRequest[] = [];
  for (const row of rows) {
    if (!row.mergedAt) continue;
    let labels: string[] = [];
    try {
      const parsedLabels = JSON.parse(row.labelsJson ?? "[]") as unknown;
      if (Array.isArray(parsedLabels)) {
        labels = parsedLabels.filter((label): label is string => typeof label === "string");
      }
    } catch {
      labels = [];
    }
    const item: MergedPullRequest = {
      id: row.id,
      number: row.number,
      title: row.title,
      mergedAt: toUtcDate(row.mergedAt),
      authorLogin: row.authorLogin ?? "",
      repoId: row.repoId,
      repoFullName: row.repoFullName,
      htmlUrl: row.htmlUrl ?? "",
      labels,
    };
    if (matchesTimelineFilters(item, parsed)) {
      items.push(item);
    }
  }
  return items;
}

export async function queryTimeline(
  db: Database,
  filters: TimelineFilters,
): Promise<TimelineQueryResult> {
  const parsed = parseTimelineFilters(filters);
  const items = await loadMergedPullRequests(db, parsed);
  const groups = groupMergedPrs(items, parsed.groupBy, parsed.timeZone);
  return {
    items,
    groups,
    summary: summarizeTimeline(groups),
  };
}
