import { z } from "zod";

export const timelineGroupByValues = ["month", "week", "day"] as const;
export type TimelineGroupBy = (typeof timelineGroupByValues)[number];

export const timelineFiltersSchema = z.object({
  orgId: z.string().min(1),
  repoId: z.string().min(1).optional(),
  authorLogin: z.string().min(1).optional(),
  label: z.string().min(1).optional(),
  from: z.string().min(1).optional(),
  to: z.string().min(1).optional(),
  groupBy: z.enum(timelineGroupByValues),
  timeZone: z.string().min(1),
});

export type TimelineFilters = z.infer<typeof timelineFiltersSchema>;

export type MergedPullRequest = {
  id: string;
  number: number;
  title: string;
  mergedAt: Date | string;
  authorLogin: string;
  repoId: string;
  repoFullName: string;
  htmlUrl: string;
  labels: string[];
};

export type TimelineGroup = {
  key: string;
  label: string;
  items: MergedPullRequest[];
};

export type TimelineSummary = {
  totalMerged: number;
  uniqueAuthors: number;
  uniqueRepos: number;
};

type ZonedDate = {
  year: number;
  month: number;
  day: number;
};

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MONTH_SHORT_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function parseTimelineFilters(input: unknown): TimelineFilters {
  return timelineFiltersSchema.parse(input);
}

export function assertTimeZone(timeZone: string): string {
  try {
    Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return timeZone;
  } catch {
    throw new Error(`Invalid time zone: ${timeZone}`);
  }
}

export function toUtcDate(value: Date | string): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid mergedAt value: ${String(value)}`);
  }
  return date;
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

function monthName(month: number, short: boolean): string {
  const labels = short ? MONTH_SHORT_LABELS : MONTH_LABELS;
  const label = labels[month - 1];
  if (!label) {
    throw new Error(`Invalid month: ${month}`);
  }
  return label;
}

/** Calendar Y-M-D for an instant in an IANA time zone, using Intl parts. */
export function getZonedDate(instant: Date, timeZone: string): ZonedDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: assertTimeZone(timeZone),
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(instant);

  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  if (!year || !month || !day) {
    throw new Error("Unable to resolve zoned calendar date");
  }
  return { year, month, day };
}

function weekdayIndex(date: ZonedDate): number {
  // Use UTC noon of the civil date so weekday is stable and independent of local DST.
  return new Date(Date.UTC(date.year, date.month - 1, date.day, 12)).getUTCDay();
}

function addCalendarDays(date: ZonedDate, days: number): ZonedDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days, 12));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function startOfIsoWeek(date: ZonedDate): ZonedDate {
  const weekday = weekdayIndex(date);
  const daysFromMonday = (weekday + 6) % 7;
  return addCalendarDays(date, -daysFromMonday);
}

function ymdKey(date: ZonedDate): string {
  return `${date.year}-${pad2(date.month)}-${pad2(date.day)}`;
}

function formatDayLabel(date: ZonedDate): string {
  return `${monthName(date.month, false)} ${date.day}, ${date.year}`;
}

function formatMonthLabel(date: ZonedDate): string {
  return `${monthName(date.month, false)} ${date.year}`;
}

function formatWeekLabel(start: ZonedDate, end: ZonedDate): string {
  const startMonth = monthName(start.month, true);
  const endMonth = monthName(end.month, true);
  if (start.year === end.year && start.month === end.month) {
    return `${startMonth} ${start.day}-${end.day}, ${start.year}`;
  }
  if (start.year === end.year) {
    return `${startMonth} ${start.day}-${endMonth} ${end.day}, ${start.year}`;
  }
  return `${startMonth} ${start.day}, ${start.year} - ${endMonth} ${end.day}, ${end.year}`;
}

function bucketFor(
  mergedAt: Date,
  groupBy: TimelineGroupBy,
  timeZone: string,
): { key: string; label: string } {
  const zoned = getZonedDate(mergedAt, timeZone);
  if (groupBy === "day") {
    return { key: ymdKey(zoned), label: formatDayLabel(zoned) };
  }
  if (groupBy === "month") {
    return {
      key: `${zoned.year}-${pad2(zoned.month)}`,
      label: formatMonthLabel(zoned),
    };
  }
  const start = startOfIsoWeek(zoned);
  const end = addCalendarDays(start, 6);
  return { key: ymdKey(start), label: formatWeekLabel(start, end) };
}

function compareMergedDesc(a: MergedPullRequest, b: MergedPullRequest): number {
  return toUtcDate(b.mergedAt).getTime() - toUtcDate(a.mergedAt).getTime();
}

/**
 * Bucket merged pull requests by local calendar month, ISO week, or day.
 * Groups and items are newest first. Labels never use dash punctuation
 * except ASCII hyphens in week ranges such as "Dec 22-28, 2026".
 */
export function groupMergedPrs(
  prs: MergedPullRequest[],
  groupBy: TimelineGroupBy,
  timeZone: string,
): TimelineGroup[] {
  const zone = assertTimeZone(timeZone);
  const buckets = new Map<string, TimelineGroup>();

  for (const pr of prs) {
    const mergedAt = toUtcDate(pr.mergedAt);
    const bucket = bucketFor(mergedAt, groupBy, zone);
    const existing = buckets.get(bucket.key);
    if (existing) {
      existing.items.push(pr);
    } else {
      buckets.set(bucket.key, { key: bucket.key, label: bucket.label, items: [pr] });
    }
  }

  const groups = [...buckets.values()];
  groups.sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
  for (const group of groups) {
    group.items.sort(compareMergedDesc);
  }
  return groups;
}

export function summarizeTimeline(groups: TimelineGroup[]): TimelineSummary {
  const authors = new Set<string>();
  const repos = new Set<string>();
  let totalMerged = 0;

  for (const group of groups) {
    for (const item of group.items) {
      totalMerged += 1;
      if (item.authorLogin) authors.add(item.authorLogin.toLowerCase());
      if (item.repoId) repos.add(item.repoId);
    }
  }

  return {
    totalMerged,
    uniqueAuthors: authors.size,
    uniqueRepos: repos.size,
  };
}

export function matchesTimelineFilters(pr: MergedPullRequest, filters: TimelineFilters): boolean {
  if (filters.repoId && pr.repoId !== filters.repoId) return false;
  if (filters.authorLogin && pr.authorLogin.toLowerCase() !== filters.authorLogin.toLowerCase()) {
    return false;
  }
  if (filters.label) {
    const wanted = filters.label.toLowerCase();
    if (!pr.labels.some((label) => label.toLowerCase() === wanted)) return false;
  }
  const mergedAt = toUtcDate(pr.mergedAt).getTime();
  if (filters.from) {
    const from = Date.parse(filters.from);
    if (!Number.isNaN(from) && mergedAt < from) return false;
  }
  if (filters.to) {
    const to = Date.parse(filters.to);
    if (!Number.isNaN(to) && mergedAt > to) return false;
  }
  return true;
}
