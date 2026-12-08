const relativeFormatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

const DIVISIONS: Array<{ amount: number; unit: Intl.RelativeTimeFormatUnit }> = [
  { amount: 60, unit: "second" },
  { amount: 60, unit: "minute" },
  { amount: 24, unit: "hour" },
  { amount: 7, unit: "day" },
  { amount: 4.34524, unit: "week" },
  { amount: 12, unit: "month" },
  { amount: Number.POSITIVE_INFINITY, unit: "year" },
];

export function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatAbsolute(value: Date | string | null | undefined): string {
  const date = toDate(value);
  if (!date) return "—";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatRelative(value: Date | string | null | undefined, now = Date.now()): string {
  const date = toDate(value);
  if (!date) return "—";

  let duration = (date.getTime() - now) / 1000;
  for (const division of DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return relativeFormatter.format(Math.round(duration), division.unit);
    }
    duration /= division.amount;
  }
  return formatAbsolute(date);
}

export function checksStatusLabel(status: string): {
  label: string;
  variant: "success" | "danger" | "warning" | "info" | "secondary";
} {
  switch (status) {
    case "success":
    case "passing":
      return { label: "Passing", variant: "success" };
    case "failure":
    case "failing":
    case "error":
      return { label: "Failing", variant: "danger" };
    case "pending":
    case "queued":
    case "in_progress":
      return { label: "Pending", variant: "warning" };
    case "cancelled":
    case "canceled":
    case "skipped":
      return { label: "Cancelled", variant: "secondary" };
    case "neutral":
      return { label: "Neutral", variant: "secondary" };
    case "unknown":
    case "":
      // Default DB value until check_run webhooks update the PR.
      return { label: "No checks", variant: "secondary" };
    default:
      return {
        label: status.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()),
        variant: "info",
      };
  }
}

export function prStateLabel(state: string): {
  label: string;
  variant: "success" | "danger" | "warning" | "info" | "secondary";
} {
  switch (state) {
    case "open":
      return { label: "Open", variant: "success" };
    case "merged":
      return { label: "Merged", variant: "info" };
    case "closed":
      return { label: "Closed", variant: "danger" };
    case "draft":
      return { label: "Draft", variant: "secondary" };
    default:
      return {
        label: state.replace(/^\w/, (c) => c.toUpperCase()),
        variant: "secondary",
      };
  }
}

export function syncStatusLabel(status: string): {
  label: string;
  variant: "success" | "danger" | "warning" | "info" | "secondary";
} {
  switch (status) {
    case "synced":
    case "ready":
    case "ok":
      return { label: "Synced", variant: "success" };
    case "syncing":
    case "pending":
      return { label: "Syncing", variant: "warning" };
    case "error":
    case "failed":
      return { label: "Error", variant: "danger" };
    default:
      return {
        label: status.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()),
        variant: "secondary",
      };
  }
}

export function reviewRunStatusLabel(status: string): {
  label: string;
  variant: "success" | "danger" | "warning" | "info" | "secondary";
} {
  switch (status) {
    case "completed":
    case "succeeded":
    case "success":
      return { label: "Completed", variant: "success" };
    case "running":
    case "queued":
    case "pending":
      return { label: status.replace(/^\w/, (c) => c.toUpperCase()), variant: "warning" };
    case "failed":
    case "error":
      return { label: "Failed", variant: "danger" };
    case "cancelled":
    case "canceled":
      return { label: "Cancelled", variant: "secondary" };
    default:
      return {
        label: status.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()),
        variant: "secondary",
      };
  }
}

export function reviewOutcomeLabel(outcome: string | null | undefined): {
  label: string;
  variant: "success" | "danger" | "warning" | "info" | "secondary";
} {
  if (!outcome) return { label: "—", variant: "secondary" };
  switch (outcome) {
    case "pass":
    case "passed":
    case "success":
      return { label: "Pass", variant: "success" };
    case "fail":
    case "failed":
    case "failure":
      return { label: "Fail", variant: "danger" };
    case "neutral":
      return { label: "Neutral", variant: "secondary" };
    default:
      return {
        label: outcome.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()),
        variant: "info",
      };
  }
}
