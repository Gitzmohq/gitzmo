import { describe, expect, it } from "vitest";
import { toCsv, toMarkdown } from "./export";
import { groupMergedPrs, summarizeTimeline } from "./query";

const groups = groupMergedPrs(
  [
    {
      id: "pr_1",
      number: 12,
      title: 'Fix "quotes", commas',
      mergedAt: "2026-12-22T15:04:00.000Z",
      authorLogin: "ada",
      repoId: "repo_1",
      repoFullName: "acme/app",
      htmlUrl: "https://github.com/acme/app/pull/12",
      labels: ["bug", "ui"],
    },
  ],
  "month",
  "UTC",
);

const summary = summarizeTimeline(groups);

describe("toMarkdown", () => {
  it("includes summary counts and grouped pull requests", () => {
    const markdown = toMarkdown(groups, summary);
    expect(markdown).toContain("# Merged pull request timeline");
    expect(markdown).toContain("- Merged: 1");
    expect(markdown).toContain("## December 2026");
    expect(markdown).toContain('[#12 Fix "quotes", commas](https://github.com/acme/app/pull/12)');
    expect(markdown).toContain("by ada");
    expect(markdown.includes("\u2014")).toBe(false);
  });

  it("handles an empty timeline", () => {
    expect(toMarkdown([], { totalMerged: 0, uniqueAuthors: 0, uniqueRepos: 0 })).toContain(
      "No merged pull requests in this range.",
    );
  });
});

describe("toCsv", () => {
  it("writes a header and escaped rows", () => {
    const csv = toCsv(groups);
    const lines = csv.trimEnd().split("\n");
    expect(lines[0]).toBe(
      "group_key,group_label,id,number,title,merged_at,author_login,repo_id,repo_full_name,html_url,labels",
    );
    expect(lines[1]).toContain("2026-12");
    expect(lines[1]).toContain("December 2026");
    expect(lines[1]).toContain('"Fix ""quotes"", commas"');
    expect(lines[1]).toContain("bug;ui");
  });
});
