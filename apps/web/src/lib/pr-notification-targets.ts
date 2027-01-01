export type NotificationDraft = {
  userId: string;
  type: "pr_mention" | "pr_reply";
};

/**
 * Decide who should be notified for a new comment.
 * Reply alerts go to the parent author. Mentions notify other members.
 * The actor is never notified. If the parent author is also mentioned, they
 * receive a single reply notification.
 */
export function notificationTargetsForComment(options: {
  actorUserId: string;
  parentAuthorUserId?: string | null;
  mentionedUserIds: string[];
}): NotificationDraft[] {
  const targets: NotificationDraft[] = [];
  const seen = new Set<string>([options.actorUserId]);

  if (options.parentAuthorUserId && !seen.has(options.parentAuthorUserId)) {
    targets.push({ userId: options.parentAuthorUserId, type: "pr_reply" });
    seen.add(options.parentAuthorUserId);
  }

  for (const userId of options.mentionedUserIds) {
    if (seen.has(userId)) continue;
    targets.push({ userId, type: "pr_mention" });
    seen.add(userId);
  }

  return targets;
}
