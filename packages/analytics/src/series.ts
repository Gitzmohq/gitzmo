import { isBotLogin } from "./metrics";

export type AnalyticsRangePreset = "7d" | "30d" | "90d" | "custom";

export type ResolvedAnalyticsRange = {
  preset: AnalyticsRangePreset;
  from: Date;
  to: Date;
  fromDay: string;
  toDay: string;
};

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function resolveAnalyticsRange(input: {
  preset?: AnalyticsRangePreset | string | null;
  from?: string | null;
  to?: string | null;
  now?: Date;
}): ResolvedAnalyticsRange {
  const now = input.now ?? new Date();
  const to = input.to ? new Date(`${input.to}T23:59:59.999Z`) : now;
  const presetRaw = input.preset ?? "30d";
  const preset: AnalyticsRangePreset =
    presetRaw === "7d" || presetRaw === "90d" || presetRaw === "custom" || presetRaw === "30d"
      ? presetRaw
      : "30d";

  if (preset === "custom" && input.from) {
    const from = new Date(`${input.from}T00:00:00.000Z`);
    const safeFrom = Number.isNaN(from.getTime())
      ? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000)
      : from;
    const safeTo = Number.isNaN(to.getTime()) ? now : to;
    const orderedFrom = safeFrom.getTime() <= safeTo.getTime() ? safeFrom : safeTo;
    const orderedTo = safeFrom.getTime() <= safeTo.getTime() ? safeTo : safeFrom;
    return {
      preset: "custom",
      from: orderedFrom,
      to: orderedTo,
      fromDay: dayKey(orderedFrom),
      toDay: dayKey(orderedTo),
    };
  }

  const days = preset === "7d" ? 7 : preset === "90d" ? 90 : 30;
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  from.setUTCHours(0, 0, 0, 0);
  return {
    preset,
    from,
    to,
    fromDay: dayKey(from),
    toDay: dayKey(to),
  };
}

export function enumerateDays(fromDay: string, toDay: string): string[] {
  const days: string[] = [];
  const cursor = new Date(`${fromDay}T00:00:00.000Z`);
  const end = new Date(`${toDay}T00:00:00.000Z`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime())) return days;
  while (cursor <= end) {
    days.push(dayKey(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export type DailyThroughputPoint = {
  date: string;
  opened: number;
  merged: number;
  closed: number;
};

export function buildThroughputSeries(
  days: string[],
  rows: Array<{ day: string; prsOpened: number; prsMerged: number; prsClosed?: number }>,
): DailyThroughputPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return days.map((date) => {
    const row = byDay.get(date);
    return {
      date,
      opened: row?.prsOpened ?? 0,
      merged: row?.prsMerged ?? 0,
      closed: row?.prsClosed ?? 0,
    };
  });
}

export type ChurnPoint = {
  date: string;
  additions: number;
  deletions: number;
};

export function buildChurnSeries(
  days: string[],
  rows: Array<{ day: string; additions: number; deletions: number }>,
): ChurnPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return days.map((date) => {
    const row = byDay.get(date);
    return {
      date,
      additions: row?.additions ?? 0,
      deletions: row?.deletions ?? 0,
    };
  });
}

export type CiTrendPoint = {
  date: string;
  successes: number;
  failures: number;
  passRate: number | null;
  avgDurationSeconds: number | null;
};

export function buildCiTrendSeries(
  days: string[],
  rows: Array<{
    day: string;
    ciSuccesses: number;
    ciFailures: number;
    ciDurationSeconds: number;
  }>,
): CiTrendPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return days.map((date) => {
    const row = byDay.get(date);
    const successes = row?.ciSuccesses ?? 0;
    const failures = row?.ciFailures ?? 0;
    const total = successes + failures;
    const duration = row?.ciDurationSeconds ?? 0;
    return {
      date,
      successes,
      failures,
      passRate: total === 0 ? null : successes / total,
      avgDurationSeconds: total === 0 ? null : Math.round(duration / total),
    };
  });
}

export type AiUsagePoint = {
  date: string;
  reviews: number;
  findings: number;
  costUsd: number;
};

export function buildAiUsageSeries(
  days: string[],
  rows: Array<{ day: string; aiReviews: number; aiFindings: number; aiCostUsd: number }>,
): AiUsagePoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return days.map((date) => {
    const row = byDay.get(date);
    return {
      date,
      reviews: row?.aiReviews ?? 0,
      findings: row?.aiFindings ?? 0,
      costUsd: row?.aiCostUsd ?? 0,
    };
  });
}

export type BugTrendPoint = {
  date: string;
  opened: number;
  resolved: number;
};

export function buildBugTrendSeries(
  days: string[],
  rows: Array<{ day: string; bugsOpened: number; bugsResolved: number }>,
): BugTrendPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return days.map((date) => {
    const row = byDay.get(date);
    return {
      date,
      opened: row?.bugsOpened ?? 0,
      resolved: row?.bugsResolved ?? 0,
    };
  });
}

export type SizeBucket = {
  bucket: "XS" | "S" | "M" | "L" | "XL";
  count: number;
};

export function classifyPrSize(additions: number, deletions: number): SizeBucket["bucket"] {
  const size = Math.max(0, additions) + Math.max(0, deletions);
  if (size < 50) return "XS";
  if (size < 200) return "S";
  if (size < 500) return "M";
  if (size < 1000) return "L";
  return "XL";
}

export function buildPrSizeDistribution(
  rows: Array<{ additions: number; deletions: number }>,
): SizeBucket[] {
  const counts: Record<SizeBucket["bucket"], number> = { XS: 0, S: 0, M: 0, L: 0, XL: 0 };
  for (const row of rows) {
    counts[classifyPrSize(row.additions, row.deletions)] += 1;
  }
  return (["XS", "S", "M", "L", "XL"] as const).map((bucket) => ({
    bucket,
    count: counts[bucket],
  }));
}

export type NamedCount = {
  name: string;
  count: number;
};

export function buildNamedCounts(
  values: Array<string | null | undefined>,
  options?: { limit?: number; excludeBots?: boolean },
): NamedCount[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (!value) continue;
    if (options?.excludeBots && isBotLogin(value)) continue;
    const key = value.trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, options?.limit ?? 12);
}

export type ContributorScore = {
  login: string;
  commits: number;
  prsOpened: number;
  prsMerged: number;
  reviews: number;
  score: number;
};

export function buildContributorLeaderboard(input: {
  commits: Array<{ authorLogin: string | null }>;
  openedPrs: Array<{ authorLogin: string | null }>;
  mergedPrs: Array<{ authorLogin: string | null }>;
  reviews: Array<{ authorLogin: string | null }>;
  limit?: number;
}): ContributorScore[] {
  const scores = new Map<string, ContributorScore>();
  const touch = (login: string | null | undefined) => {
    if (!login || isBotLogin(login)) return null;
    const key = login.trim();
    if (!key) return null;
    let row = scores.get(key.toLowerCase());
    if (!row) {
      row = { login: key, commits: 0, prsOpened: 0, prsMerged: 0, reviews: 0, score: 0 };
      scores.set(key.toLowerCase(), row);
    }
    return row;
  };

  for (const commit of input.commits) {
    const row = touch(commit.authorLogin);
    if (row) row.commits += 1;
  }
  for (const pr of input.openedPrs) {
    const row = touch(pr.authorLogin);
    if (row) row.prsOpened += 1;
  }
  for (const pr of input.mergedPrs) {
    const row = touch(pr.authorLogin);
    if (row) row.prsMerged += 1;
  }
  for (const review of input.reviews) {
    const row = touch(review.authorLogin);
    if (row) row.reviews += 1;
  }

  return [...scores.values()]
    .map((row) => ({
      ...row,
      score: row.commits + row.prsOpened * 2 + row.prsMerged * 3 + row.reviews * 2,
    }))
    .sort((a, b) => b.score - a.score || a.login.localeCompare(b.login))
    .slice(0, input.limit ?? 12);
}

export type WorkflowStats = {
  name: string;
  runs: number;
  failures: number;
  failRate: number;
  avgDurationSeconds: number | null;
  flakeCount: number;
};

export function buildWorkflowStats(
  runs: Array<{
    name: string | null;
    conclusion: string | null;
    headSha: string | null;
    durationSeconds: number | null;
  }>,
  options?: { limit?: number },
): { slowest: WorkflowStats[]; flakiest: WorkflowStats[] } {
  type Acc = {
    name: string;
    runs: number;
    failures: number;
    durationTotal: number;
    durationCount: number;
    bySha: Map<string, Set<string>>;
  };
  const byName = new Map<string, Acc>();

  for (const run of runs) {
    const name = run.name?.trim() || "Unnamed workflow";
    let acc = byName.get(name);
    if (!acc) {
      acc = {
        name,
        runs: 0,
        failures: 0,
        durationTotal: 0,
        durationCount: 0,
        bySha: new Map(),
      };
      byName.set(name, acc);
    }
    acc.runs += 1;
    if (run.conclusion === "failure" || run.conclusion === "timed_out") acc.failures += 1;
    if (run.durationSeconds != null && run.durationSeconds >= 0) {
      acc.durationTotal += run.durationSeconds;
      acc.durationCount += 1;
    }
    if (run.headSha && run.conclusion) {
      let set = acc.bySha.get(run.headSha);
      if (!set) {
        set = new Set();
        acc.bySha.set(run.headSha, set);
      }
      set.add(run.conclusion);
    }
  }

  const stats: WorkflowStats[] = [...byName.values()].map((acc) => {
    let flakeCount = 0;
    for (const conclusions of acc.bySha.values()) {
      if (
        (conclusions.has("failure") || conclusions.has("timed_out")) &&
        conclusions.has("success")
      ) {
        flakeCount += 1;
      }
    }
    return {
      name: acc.name,
      runs: acc.runs,
      failures: acc.failures,
      failRate: acc.runs === 0 ? 0 : acc.failures / acc.runs,
      avgDurationSeconds:
        acc.durationCount === 0 ? null : Math.round(acc.durationTotal / acc.durationCount),
      flakeCount,
    };
  });

  const limit = options?.limit ?? 8;
  const slowest = [...stats]
    .filter((row) => row.avgDurationSeconds != null)
    .sort((a, b) => (b.avgDurationSeconds ?? 0) - (a.avgDurationSeconds ?? 0))
    .slice(0, limit);
  const flakiest = [...stats]
    .filter((row) => row.flakeCount > 0 || row.failRate > 0)
    .sort((a, b) => b.flakeCount - a.flakeCount || b.failRate - a.failRate || b.runs - a.runs)
    .slice(0, limit);
  return { slowest, flakiest };
}

export type RepoComparisonRow = {
  repoId: string;
  repoFullName: string;
  prsOpened: number;
  prsMerged: number;
  commits: number;
  ciPassRate: number | null;
  aiReviews: number;
  bugsOpened: number;
  medianMergeSeconds: number | null;
};

export function buildRepoComparisons(
  rows: Array<{
    repoId: string;
    repoFullName: string;
    prsOpened: number;
    prsMerged: number;
    commits: number;
    ciSuccesses: number;
    ciFailures: number;
    aiReviews: number;
    bugsOpened: number;
    medianMergeSeconds: number | null;
  }>,
): RepoComparisonRow[] {
  return [...rows]
    .map((row) => {
      const total = row.ciSuccesses + row.ciFailures;
      return {
        repoId: row.repoId,
        repoFullName: row.repoFullName,
        prsOpened: row.prsOpened,
        prsMerged: row.prsMerged,
        commits: row.commits,
        ciPassRate: total === 0 ? null : row.ciSuccesses / total,
        aiReviews: row.aiReviews,
        bugsOpened: row.bugsOpened,
        medianMergeSeconds: row.medianMergeSeconds,
      };
    })
    .sort((a, b) => b.prsMerged - a.prsMerged || a.repoFullName.localeCompare(b.repoFullName));
}

export function averageOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function parseFindingSeverities(findingsJson: string | null | undefined): string[] {
  if (!findingsJson) return [];
  try {
    const parsed = JSON.parse(findingsJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const severity = (item as { severity?: unknown }).severity;
        return typeof severity === "string" ? severity.toLowerCase() : null;
      })
      .filter((value): value is string => Boolean(value));
  } catch {
    return [];
  }
}
