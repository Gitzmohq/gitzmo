import { describe, expect, it } from "vitest";
import { buildReviewSummaryMarkdown } from "./review-post";

describe("buildReviewSummaryMarkdown", () => {
  it("includes summary, outcome, and findings table", () => {
    const md = buildReviewSummaryMarkdown({
      summary: "Looks mostly good.",
      outcome: "failure",
      findings: [
        {
          path: "src/a.ts",
          line: 12,
          severity: "high",
          message: "Null deref",
        },
      ],
    });
    expect(md).toContain("Gitzmo AI review");
    expect(md).toContain("Looks mostly good.");
    expect(md).toContain("failure");
    expect(md).toContain("src/a.ts:12");
    expect(md).toContain("@<app-slug> review");
  });
});
