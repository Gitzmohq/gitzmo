import type { TimelineGroup, TimelineSummary } from "./query";
import { toUtcDate } from "./query";

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

function isoMergedAt(value: Date | string): string {
  return toUtcDate(value).toISOString();
}

/** Markdown export of grouped merged pull requests. */
export function toMarkdown(groups: TimelineGroup[], summary: TimelineSummary): string {
  const lines: string[] = [
    "# Merged pull request timeline",
    "",
    `- Merged: ${summary.totalMerged}`,
    `- Authors: ${summary.uniqueAuthors}`,
    `- Repositories: ${summary.uniqueRepos}`,
    "",
  ];

  if (groups.length === 0) {
    lines.push("No merged pull requests in this range.");
    lines.push("");
    return lines.join("\n");
  }

  for (const group of groups) {
    lines.push(`## ${group.label}`);
    lines.push("");
    for (const item of group.items) {
      const author = item.authorLogin || "unknown";
      const title = item.htmlUrl
        ? `[#${item.number} ${item.title}](${item.htmlUrl})`
        : `#${item.number} ${item.title}`;
      const labels = item.labels.length > 0 ? ` (${item.labels.join(", ")})` : "";
      lines.push(
        `- ${title} in ${item.repoFullName} by ${author} at ${isoMergedAt(item.mergedAt)}${labels}`,
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}

/** CSV export with one row per merged pull request. */
export function toCsv(groups: TimelineGroup[]): string {
  const header = [
    "group_key",
    "group_label",
    "id",
    "number",
    "title",
    "merged_at",
    "author_login",
    "repo_id",
    "repo_full_name",
    "html_url",
    "labels",
  ];
  const rows = [header.map(csvCell).join(",")];

  for (const group of groups) {
    for (const item of group.items) {
      rows.push(
        [
          group.key,
          group.label,
          item.id,
          item.number,
          item.title,
          isoMergedAt(item.mergedAt),
          item.authorLogin,
          item.repoId,
          item.repoFullName,
          item.htmlUrl,
          item.labels.join(";"),
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }

  return `${rows.join("\n")}\n`;
}
