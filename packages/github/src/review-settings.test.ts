import { describe, expect, it } from "vitest";
import {
  parseIgnorePathsJson,
  serializeIgnorePaths,
  shouldReviewPullRequest,
} from "./review-settings";

describe("review settings", () => {
  it("round-trips ignore path JSON", () => {
    const paths = ["**/dist/**", "**/pnpm-lock.yaml"];
    expect(parseIgnorePathsJson(serializeIgnorePaths(paths))).toEqual(paths);
  });

  it("gates webhook reviews on enable + draft flags + action", () => {
    const settings = {
      enabled: true,
      ignorePaths: [],
      strictness: "medium" as const,
      reviewDrafts: false,
    };
    expect(
      shouldReviewPullRequest({
        action: "opened",
        draft: false,
        settings,
        repoEnabled: true,
      }),
    ).toBe(true);
    expect(
      shouldReviewPullRequest({
        action: "opened",
        draft: true,
        settings,
        repoEnabled: true,
      }),
    ).toBe(false);
    expect(
      shouldReviewPullRequest({
        action: "edited",
        draft: false,
        settings,
        repoEnabled: true,
      }),
    ).toBe(false);
    expect(
      shouldReviewPullRequest({
        action: "synchronize",
        draft: false,
        settings: { ...settings, enabled: false },
        repoEnabled: true,
      }),
    ).toBe(false);
  });
});
