import { describe, expect, it } from "vitest";
import { notificationTargetsForComment } from "./pr-notification-targets";

describe("notification targets", () => {
  it("notifies the parent author about a reply", () => {
    expect(
      notificationTargetsForComment({
        actorUserId: "ada",
        parentAuthorUserId: "grace",
        mentionedUserIds: [],
      }),
    ).toEqual([{ userId: "grace", type: "pr_reply" }]);
  });

  it("does not notify the actor about their own reply", () => {
    expect(
      notificationTargetsForComment({
        actorUserId: "ada",
        parentAuthorUserId: "ada",
        mentionedUserIds: ["ada"],
      }),
    ).toEqual([]);
  });

  it("sends one reply alert when the parent author is also mentioned", () => {
    expect(
      notificationTargetsForComment({
        actorUserId: "ada",
        parentAuthorUserId: "grace",
        mentionedUserIds: ["grace", "linus"],
      }),
    ).toEqual([
      { userId: "grace", type: "pr_reply" },
      { userId: "linus", type: "pr_mention" },
    ]);
  });
});
