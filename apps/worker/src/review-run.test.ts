import { reviewRunPayloadSchema } from "@gitzmo/jobs";
import { describe, expect, it } from "vitest";

describe("review.run payload", () => {
  it("accepts webhook and mention triggers", () => {
    const base = {
      orgId: "org_1",
      repoId: "repo_1",
      pullNumber: 12,
      headSha: "abcdef0123456789",
    };
    expect(reviewRunPayloadSchema.parse({ ...base, trigger: "webhook" }).trigger).toBe("webhook");
    expect(reviewRunPayloadSchema.parse({ ...base, trigger: "mention" }).trigger).toBe("mention");
    expect(reviewRunPayloadSchema.parse(base).trigger).toBe("webhook");
  });
});
