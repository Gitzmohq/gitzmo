import { describe, expect, it } from "vitest";
import {
  groupMergedPrs,
  type MergedPullRequest,
  matchesTimelineFilters,
  summarizeTimeline,
  type TimelineFilters,
} from "./query";

function pr(
  overrides: Partial<MergedPullRequest> & Pick<MergedPullRequest, "id" | "mergedAt">,
): MergedPullRequest {
  return {
    number: 1,
    title: "Example",
    authorLogin: "ada",
    repoId: "repo_1",
    repoFullName: "acme/app",
    htmlUrl: "https://github.com/acme/app/pull/1",
    labels: [],
    ...overrides,
  };
}

describe("groupMergedPrs", () => {
  it("groups by month in the requested time zone", () => {
    const groups = groupMergedPrs(
      [
        pr({ id: "a", mergedAt: "2026-12-01T02:00:00.000Z", number: 2, title: "Late UTC" }),
        pr({ id: "b", mergedAt: "2026-12-15T18:00:00.000Z", number: 3, title: "Mid month" }),
      ],
      "month",
      "America/Los_Angeles",
    );

    expect(groups.map((group) => group.label)).toEqual(["December 2026", "November 2026"]);
    expect(groups[0]?.items.map((item) => item.id)).toEqual(["b"]);
    expect(groups[1]?.items.map((item) => item.id)).toEqual(["a"]);
  });

  it("groups by ISO week with ASCII hyphen labels", () => {
    const groups = groupMergedPrs(
      [
        pr({ id: "mon", mergedAt: "2026-12-21T12:00:00.000Z" }),
        pr({ id: "sun", mergedAt: "2026-12-27T12:00:00.000Z" }),
        pr({ id: "prev", mergedAt: "2026-12-20T12:00:00.000Z" }),
      ],
      "week",
      "UTC",
    );

    expect(groups).toHaveLength(2);
    expect(groups[0]?.key).toBe("2026-12-21");
    expect(groups[0]?.label).toBe("Dec 21-27, 2026");
    expect(groups[0]?.items.map((item) => item.id)).toEqual(["sun", "mon"]);
    expect(groups[1]?.label).toBe("Dec 14-20, 2026");
    for (const group of groups) {
      expect(group.label.includes("\u2013")).toBe(false);
      expect(group.label.includes("\u2014")).toBe(false);
    }
  });

  it("labels weeks that cross months and years", () => {
    const crossMonth = groupMergedPrs(
      [pr({ id: "x", mergedAt: "2026-12-31T12:00:00.000Z" })],
      "week",
      "UTC",
    );
    expect(crossMonth[0]?.label).toBe("Dec 28, 2026 - Jan 3, 2027");

    const crossYear = groupMergedPrs(
      [pr({ id: "y", mergedAt: "2026-01-01T12:00:00.000Z" })],
      "week",
      "UTC",
    );
    expect(crossYear[0]?.label).toBe("Dec 29, 2025 - Jan 4, 2026");
  });

  it("groups by local day", () => {
    const groups = groupMergedPrs(
      [pr({ id: "d", mergedAt: "2026-12-22T08:00:00.000Z" })],
      "day",
      "UTC",
    );
    expect(groups[0]?.key).toBe("2026-12-22");
    expect(groups[0]?.label).toBe("December 22, 2026");
  });

  it("returns no groups for an empty list", () => {
    expect(groupMergedPrs([], "month", "UTC")).toEqual([]);
  });
});

describe("summarizeTimeline", () => {
  it("counts merged pull requests, authors, and repos", () => {
    const groups = groupMergedPrs(
      [
        pr({ id: "1", mergedAt: "2026-12-02T00:00:00.000Z", authorLogin: "Ada", repoId: "r1" }),
        pr({ id: "2", mergedAt: "2026-12-03T00:00:00.000Z", authorLogin: "ada", repoId: "r2" }),
        pr({ id: "3", mergedAt: "2026-11-03T00:00:00.000Z", authorLogin: "grace", repoId: "r1" }),
      ],
      "month",
      "UTC",
    );

    expect(summarizeTimeline(groups)).toEqual({
      totalMerged: 3,
      uniqueAuthors: 2,
      uniqueRepos: 2,
    });
  });
});

describe("matchesTimelineFilters", () => {
  const filters: TimelineFilters = {
    orgId: "org_1",
    groupBy: "month",
    timeZone: "UTC",
    authorLogin: "ada",
    label: "bug",
  };

  it("matches author and label case-insensitively", () => {
    expect(
      matchesTimelineFilters(
        pr({
          id: "1",
          mergedAt: "2026-12-02T00:00:00.000Z",
          authorLogin: "Ada",
          labels: ["Bug"],
        }),
        filters,
      ),
    ).toBe(true);
  });

  it("rejects a different label", () => {
    expect(
      matchesTimelineFilters(
        pr({ id: "1", mergedAt: "2026-12-02T00:00:00.000Z", labels: ["docs"] }),
        filters,
      ),
    ).toBe(false);
  });
});
