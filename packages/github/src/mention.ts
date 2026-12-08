import { githubAppSlug } from "./bot";

export type ReviewMentionMatch = {
  matched: true;
  slug: string;
};

export type ReviewMentionMiss = {
  matched: false;
};

/**
 * Detect a re-review request: mention of the configured app slug followed by `review`.
 * Example: `@gitzmo-bot review` or `@gitzmo-review please review this`.
 */
export function parseReviewMention(
  body: string | null | undefined,
  appSlug: string,
): ReviewMentionMatch | ReviewMentionMiss {
  const slug = githubAppSlug({ appSlug });
  if (!body?.trim()) return { matched: false };

  // Allow optional punctuation after the mention; require the word "review" after it.
  const pattern = new RegExp(
    `@${escapeRegExp(slug)}(?:\\[bot\\])?[\\s,.:;!-]+(?:please\\s+)?review\\b`,
    "i",
  );
  if (pattern.test(body)) {
    return { matched: true, slug };
  }
  return { matched: false };
}

export function isBotCommentAuthor(
  user: {
    login?: string | null;
    type?: string | null;
  } | null,
): boolean {
  if (!user) return false;
  if (user.type === "Bot") return true;
  return Boolean(user.login?.endsWith("[bot]"));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
