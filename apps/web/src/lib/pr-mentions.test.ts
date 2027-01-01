import { describe, expect, it } from "vitest";
import {
  activeMentionQuery,
  filterMentionCandidates,
  mentionHandleForMember,
  parseMemberMentions,
  segmentCommentBody,
} from "./pr-mentions";

const members = [
  { userId: "u1", name: "Ada Lovelace", email: "ada@example.com" },
  { userId: "u2", name: "Grace Hopper", email: "grace@example.com" },
  { userId: "u3", name: "", email: "linus@example.com" },
];

describe("pr mentions", () => {
  it("builds handles from name or email local-part", () => {
    const ada = members.find((member) => member.userId === "u1");
    const linus = members.find((member) => member.userId === "u3");
    expect(ada).toBeTruthy();
    expect(linus).toBeTruthy();
    if (!ada || !linus) return;
    expect(mentionHandleForMember(ada)).toBe("AdaLovelace");
    expect(mentionHandleForMember(linus)).toBe("linus");
  });

  it("parses unique member mentions from body text", () => {
    const matches = parseMemberMentions(
      "Hey @AdaLovelace and @grace, also @AdaLovelace again",
      members,
    );
    expect(matches.map((item) => item.userId)).toEqual(["u1", "u2"]);
  });

  it("filters autocomplete candidates", () => {
    const hits = filterMentionCandidates(members, "hop");
    expect(hits).toHaveLength(1);
    expect(hits[0]?.userId).toBe("u2");
  });

  it("detects the active @query at the caret", () => {
    expect(activeMentionQuery("Hello @Ad", 9)).toEqual({ query: "Ad", start: 6, end: 9 });
    expect(activeMentionQuery("Hello there", 11)).toBeNull();
  });

  it("segments body text for highlighted rendering", () => {
    const segments = segmentCommentBody("Ping @AdaLovelace please", members);
    expect(segments).toEqual([
      { type: "text", value: "Ping ", start: 0 },
      { type: "mention", value: "@AdaLovelace", handle: "AdaLovelace", userId: "u1", start: 5 },
      { type: "text", value: " please", start: 17 },
    ]);
  });

  it("ignores mentions inside inline code and fenced blocks", () => {
    const body = "Hi @AdaLovelace `@GraceHopper`\n```\n@linus\n```";
    const matches = parseMemberMentions(body, members);
    expect(matches.map((item) => item.userId)).toEqual(["u1"]);
  });
});
