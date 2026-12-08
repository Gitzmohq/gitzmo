import { describe, expect, it } from "vitest";
import { isBotCommentAuthor, parseReviewMention } from "./mention";

describe("parseReviewMention", () => {
  it("matches @slug review for prod and dev slugs", () => {
    expect(parseReviewMention("@gitzmo-review review", "gitzmo-review")).toEqual({
      matched: true,
      slug: "gitzmo-review",
    });
    expect(parseReviewMention("hey @gitzmo-bot please review", "gitzmo-bot")).toMatchObject({
      matched: true,
    });
  });

  it("does not match other bots or missing review keyword", () => {
    expect(parseReviewMention("@gitzmo-bot hello", "gitzmo-bot").matched).toBe(false);
    expect(parseReviewMention("@other-bot review", "gitzmo-bot").matched).toBe(false);
    expect(parseReviewMention("", "gitzmo-bot").matched).toBe(false);
  });

  it("accepts slug[bot] mention form", () => {
    expect(parseReviewMention("@gitzmo-bot[bot] review now", "gitzmo-bot").matched).toBe(true);
  });
});

describe("isBotCommentAuthor", () => {
  it("detects GitHub bot authors", () => {
    expect(isBotCommentAuthor({ type: "Bot", login: "gitzmo-bot[bot]" })).toBe(true);
    expect(isBotCommentAuthor({ type: "User", login: "octocat" })).toBe(false);
  });
});
