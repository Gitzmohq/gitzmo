import type {
  ActivityPoint,
  AuthorActivityRow,
  CiTrendPoint,
  RepoActivityRow,
  SeverityCount,
  VerdictCount,
} from "./overview-charts";

export function dayKey(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function buildDayRange(days: number, end = new Date()): string[] {
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(end);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() - offset);
    keys.push(date.toISOString().slice(0, 10));
  }
  return keys;
}

export function buildPrActivitySeries(input: {
  days: number;
  openedAt: Array<Date | string | null | undefined>;
  mergedAt: Array<Date | string | null | undefined>;
  aiReviewAt: Array<Date | string | null | undefined>;
  end?: Date;
}): ActivityPoint[] {
  const keys = buildDayRange(input.days, input.end);
  const opened = new Map(keys.map((key) => [key, 0]));
  const merged = new Map(keys.map((key) => [key, 0]));
  const reviews = new Map(keys.map((key) => [key, 0]));

  for (const value of input.openedAt) {
    const key = dayKey(value);
    if (key && opened.has(key)) opened.set(key, (opened.get(key) ?? 0) + 1);
  }
  for (const value of input.mergedAt) {
    const key = dayKey(value);
    if (key && merged.has(key)) merged.set(key, (merged.get(key) ?? 0) + 1);
  }
  for (const value of input.aiReviewAt) {
    const key = dayKey(value);
    if (key && reviews.has(key)) reviews.set(key, (reviews.get(key) ?? 0) + 1);
  }

  return keys.map((date) => ({
    date,
    prsOpened: opened.get(date) ?? 0,
    prsMerged: merged.get(date) ?? 0,
    aiReviews: reviews.get(date) ?? 0,
  }));
}

export function buildAiVerdicts(outcomes: Array<string | null | undefined>): VerdictCount[] {
  const counts = new Map<string, number>();
  for (const outcome of outcomes) {
    if (!outcome) continue;
    const key = outcome.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const preferred = ["success", "failure", "neutral", "cancelled"];
  const rows: VerdictCount[] = [];
  for (const key of preferred) {
    const count = counts.get(key);
    if (count) rows.push({ outcome: key, count });
    counts.delete(key);
  }
  for (const [outcome, count] of counts) {
    rows.push({ outcome, count });
  }
  return rows;
}

export function buildCiTrendSeries(input: {
  days: number;
  events: Array<{
    at: Date | string | null | undefined;
    status: string | null | undefined;
    conclusion: string | null | undefined;
  }>;
  isFailing: (conclusion: string | null | undefined) => boolean;
  end?: Date;
}): CiTrendPoint[] {
  const keys = buildDayRange(input.days, input.end);
  const passed = new Map(keys.map((key) => [key, 0]));
  const failed = new Map(keys.map((key) => [key, 0]));
  const pending = new Map(keys.map((key) => [key, 0]));

  for (const event of input.events) {
    const key = dayKey(event.at);
    if (!key || !passed.has(key)) continue;
    const status = (event.status ?? "").toLowerCase();
    if (status && status !== "completed") {
      pending.set(key, (pending.get(key) ?? 0) + 1);
      continue;
    }
    if (input.isFailing(event.conclusion)) {
      failed.set(key, (failed.get(key) ?? 0) + 1);
    } else if (
      event.conclusion === "success" ||
      event.conclusion === "neutral" ||
      event.conclusion === "skipped"
    ) {
      passed.set(key, (passed.get(key) ?? 0) + 1);
    } else {
      pending.set(key, (pending.get(key) ?? 0) + 1);
    }
  }

  return keys.map((date) => ({
    date,
    passed: passed.get(date) ?? 0,
    failed: failed.get(date) ?? 0,
    pending: pending.get(date) ?? 0,
  }));
}

export function buildTopRepos(input: {
  repoNameById: Map<string, string>;
  prRepoIds: string[];
  reviewRepoIds: string[];
  findingRepoCounts: Array<{ repoId: string; findings: number }>;
  limit?: number;
}): RepoActivityRow[] {
  const scores = new Map<string, { prs: number; reviews: number; findings: number }>();
  const bump = (repoId: string, field: "prs" | "reviews" | "findings", amount = 1) => {
    const current = scores.get(repoId) ?? { prs: 0, reviews: 0, findings: 0 };
    current[field] += amount;
    scores.set(repoId, current);
  };
  for (const repoId of input.prRepoIds) bump(repoId, "prs");
  for (const repoId of input.reviewRepoIds) bump(repoId, "reviews");
  for (const row of input.findingRepoCounts) bump(row.repoId, "findings", row.findings);

  return [...scores.entries()]
    .map(([repoId, counts]) => ({
      repoFullName: input.repoNameById.get(repoId) ?? repoId,
      ...counts,
      total: counts.prs + counts.reviews + counts.findings,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, input.limit ?? 8)
    .map(({ repoFullName, prs, reviews, findings }) => ({
      repoFullName,
      prs,
      reviews,
      findings,
    }));
}

export function buildFindingsSeverity(
  findingsJsonList: Array<string | null | undefined>,
): SeverityCount[] {
  const counts = new Map<string, number>([
    ["high", 0],
    ["medium", 0],
    ["low", 0],
  ]);
  for (const raw of findingsJsonList) {
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) continue;
      for (const entry of parsed) {
        if (!entry || typeof entry !== "object") continue;
        const severity = String((entry as { severity?: unknown }).severity ?? "").toLowerCase();
        if (!counts.has(severity)) continue;
        counts.set(severity, (counts.get(severity) ?? 0) + 1);
      }
    } catch {
      // Ignore malformed findings payloads.
    }
  }
  return [...counts.entries()]
    .map(([severity, count]) => ({ severity, count }))
    .filter((row) => row.count > 0);
}

export function buildAuthorActivity(input: {
  prAuthors: Array<string | null | undefined>;
  reviewAuthors: Array<string | null | undefined>;
  limit?: number;
}): AuthorActivityRow[] {
  const scores = new Map<string, { prs: number; reviews: number }>();
  for (const login of input.prAuthors) {
    if (!login) continue;
    const current = scores.get(login) ?? { prs: 0, reviews: 0 };
    current.prs += 1;
    scores.set(login, current);
  }
  for (const login of input.reviewAuthors) {
    if (!login) continue;
    const current = scores.get(login) ?? { prs: 0, reviews: 0 };
    current.reviews += 1;
    scores.set(login, current);
  }
  return [...scores.entries()]
    .map(([login, counts]) => ({
      login,
      prs: counts.prs,
      reviews: counts.reviews,
      total: counts.prs + counts.reviews,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, input.limit ?? 8)
    .map(({ login, prs, reviews }) => ({ login, prs, reviews }));
}
