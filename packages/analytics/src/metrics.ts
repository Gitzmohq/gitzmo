const KNOWN_BOT_LOGINS = new Set([
  "dependabot",
  "dependabot[bot]",
  "renovate",
  "renovate[bot]",
  "github-actions",
  "github-actions[bot]",
  "greenkeeper",
  "greenkeeper[bot]",
  "codecov",
  "codecov[bot]",
  "sentry",
  "sentry[bot]",
]);

export function isBotLogin(login: string | null | undefined): boolean {
  if (!login) return false;
  const normalized = login.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.endsWith("[bot]")) return true;
  if (KNOWN_BOT_LOGINS.has(normalized)) return true;
  if (normalized.includes("[bot]")) return true;
  if (normalized === "gitzmo-bot" || normalized.startsWith("gitzmo-bot")) return true;
  return false;
}

export function isGitzmoAiReviewer(
  login: string | null | undefined,
  appSlug = "gitzmo-bot",
): boolean {
  if (!login) return false;
  const normalized = login.trim().toLowerCase();
  const slug = appSlug.trim().toLowerCase();
  if (!normalized || !slug) return false;
  return (
    normalized === slug ||
    normalized === `${slug}[bot]` ||
    normalized === `gitzmo-bot` ||
    normalized === `gitzmo-bot[bot]` ||
    normalized.startsWith(`${slug}[bot]`)
  );
}

export function percentile(sortedAscending: number[], p: number): number | null {
  if (sortedAscending.length === 0) return null;
  if (p <= 0) return sortedAscending[0] ?? null;
  if (p >= 100) return sortedAscending[sortedAscending.length - 1] ?? null;
  const rank = (p / 100) * (sortedAscending.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  const lowVal = sortedAscending[low];
  const highVal = sortedAscending[high];
  if (lowVal === undefined || highVal === undefined) return null;
  if (low === high) return lowVal;
  const weight = rank - low;
  return lowVal + (highVal - lowVal) * weight;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return percentile(sorted, 50);
}

export type MetricEvent = {
  eventType: string;
  actorLogin?: string | null;
  occurredAt: Date;
};

export type MetricReview = {
  state: string;
  authorLogin?: string | null;
  submittedAt: Date | null;
};

export type ComputedPrMetric = {
  readyAt: Date | null;
  firstHumanReviewAt: Date | null;
  firstApprovalAt: Date | null;
  mergedAt: Date | null;
  closedAt: Date | null;
  timeToFirstHumanReviewSeconds: number | null;
  timeToFirstApprovalSeconds: number | null;
  timeToMergeSeconds: number | null;
  humanReviewCount: number;
  changesRequestedCount: number;
  botReviewCount: number;
  gitzmoAiReviewCount: number;
};

function secondsBetween(start: Date | null, end: Date | null): number | null {
  if (!start || !end) return null;
  const ms = end.getTime() - start.getTime();
  if (ms < 0) return null;
  return Math.round(ms / 1000);
}

/**
 * Compute PR workflow metrics from stored events and reviews.
 * Excludes bots and Gitzmo AI reviews from human timing by default.
 */
export function computePrMetricFromEvents(input: {
  createdAt: Date | null;
  mergedAt: Date | null;
  closedAt: Date | null;
  authorLogin?: string | null;
  events: MetricEvent[];
  reviews: MetricReview[];
  appSlug?: string;
}): ComputedPrMetric {
  const appSlug = input.appSlug ?? "gitzmo-bot";
  const readyEvent = input.events
    .filter((event) => event.eventType === "ready_for_review")
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())[0];
  const readyAt = readyEvent?.occurredAt ?? input.createdAt;

  let humanReviewCount = 0;
  let changesRequestedCount = 0;
  let botReviewCount = 0;
  let gitzmoAiReviewCount = 0;
  let firstHumanReviewAt: Date | null = null;
  let firstApprovalAt: Date | null = null;

  const reviews = [...input.reviews].sort((a, b) => {
    const at = a.submittedAt?.getTime() ?? 0;
    const bt = b.submittedAt?.getTime() ?? 0;
    return at - bt;
  });

  for (const review of reviews) {
    const login = review.authorLogin;
    if (isGitzmoAiReviewer(login, appSlug)) {
      gitzmoAiReviewCount += 1;
      continue;
    }
    if (isBotLogin(login)) {
      botReviewCount += 1;
      continue;
    }
    if (login && input.authorLogin && login.toLowerCase() === input.authorLogin.toLowerCase()) {
      // Self-reviews do not count as human review latency.
      continue;
    }
    humanReviewCount += 1;
    const state = review.state.toUpperCase();
    if (state === "CHANGES_REQUESTED") changesRequestedCount += 1;
    if (review.submittedAt && !firstHumanReviewAt) {
      firstHumanReviewAt = review.submittedAt;
    }
    if (state === "APPROVED" && review.submittedAt && !firstApprovalAt) {
      firstApprovalAt = review.submittedAt;
    }
  }

  const mergedEvent = input.events.find((event) => event.eventType === "merged");
  const closedEvent = input.events.find((event) => event.eventType === "closed");
  const mergedAt = input.mergedAt ?? mergedEvent?.occurredAt ?? null;
  const closedAt = input.closedAt ?? closedEvent?.occurredAt ?? null;

  return {
    readyAt,
    firstHumanReviewAt,
    firstApprovalAt,
    mergedAt,
    closedAt,
    timeToFirstHumanReviewSeconds: secondsBetween(readyAt, firstHumanReviewAt),
    timeToFirstApprovalSeconds: secondsBetween(readyAt, firstApprovalAt),
    timeToMergeSeconds: secondsBetween(readyAt, mergedAt),
    humanReviewCount,
    changesRequestedCount,
    botReviewCount,
    gitzmoAiReviewCount,
  };
}

export type HeatmapKind = "opened" | "reviewed";

/** Build a 7 (Sun-Sat) by 24 hour matrix in the viewer time zone. */
export function buildHeatmapBuckets(
  events: Array<{ at: Date; kind: HeatmapKind }>,
  timeZone: string,
): number[][] {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const weekdayFmt = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" });
  const hourFmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hourCycle: "h23",
  });
  const weekdayIndex: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  for (const event of events) {
    const weekday = weekdayFmt.format(event.at);
    const hourRaw = hourFmt.format(event.at);
    const hour = Number.parseInt(hourRaw, 10);
    const day = weekdayIndex[weekday];
    if (day === undefined || Number.isNaN(hour) || hour < 0 || hour > 23) continue;
    const row = grid[day];
    if (!row) continue;
    row[hour] = (row[hour] ?? 0) + 1;
  }
  return grid;
}

export function computeReviewerWorkload(reviews: Array<{ reviewer: string; count: number }>): {
  reviewers: Array<{ reviewer: string; count: number; share: number }>;
  topShare: number;
} {
  const total = reviews.reduce((sum, row) => sum + row.count, 0);
  const reviewers = [...reviews]
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count)
    .map((row) => ({
      reviewer: row.reviewer,
      count: row.count,
      share: total === 0 ? 0 : row.count / total,
    }));
  return {
    reviewers,
    topShare: reviewers[0]?.share ?? 0,
  };
}

export function computeKnowledgeRisk(fileAuthors: Array<{ path: string; authors: string[] }>): {
  singleAuthorFiles: number;
  total: number;
  ratio: number;
} {
  const total = fileAuthors.length;
  const singleAuthorFiles = fileAuthors.filter((file) => {
    const unique = new Set(file.authors.filter(Boolean).map((a) => a.toLowerCase()));
    return unique.size === 1;
  }).length;
  return {
    singleAuthorFiles,
    total,
    ratio: total === 0 ? 0 : singleAuthorFiles / total,
  };
}

export function summarizeLatency(values: number[]): {
  median: number | null;
  p90: number | null;
  count: number;
} {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    median: percentile(sorted, 50),
    p90: percentile(sorted, 90),
    count: sorted.length,
  };
}
