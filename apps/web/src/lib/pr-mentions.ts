export type MentionableMember = {
  userId: string;
  name: string;
  email: string;
  image?: string | null;
};

export type MentionMatch = {
  userId: string;
  handle: string;
  start: number;
  end: number;
};

const MENTION_TOKEN = /@([A-Za-z0-9._-]+)/g;

/** Ranges covered by fenced blocks and inline code spans. */
export function markdownCodeRanges(body: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  const fence = /(^|\n)([ \t]{0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n\2?\3[ \t]*(?=\n|$)|$)/g;
  for (const match of body.matchAll(fence)) {
    const start = match.index ?? 0;
    ranges.push({ start, end: start + match[0].length });
  }

  const inline = /`+[^`\n]*`+/g;
  for (const match of body.matchAll(inline)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (ranges.some((range) => start >= range.start && end <= range.end)) continue;
    ranges.push({ start, end });
  }
  return ranges;
}

export function isInsideMarkdownCode(index: number, body: string) {
  return markdownCodeRanges(body).some((range) => index >= range.start && index < range.end);
}

/** Stable autocomplete handle derived from display name, falling back to email local-part. */
export function mentionHandleForMember(member: Pick<MentionableMember, "name" | "email">) {
  const fromName = member.name.trim().replace(/\s+/g, "");
  if (fromName) return fromName;
  const local = member.email.split("@")[0]?.trim();
  return local && local.length > 0 ? local : "member";
}

export function buildMentionLookup(members: MentionableMember[]) {
  const byHandle = new Map<string, MentionableMember>();
  for (const member of members) {
    const handle = mentionHandleForMember(member).toLowerCase();
    if (!byHandle.has(handle)) byHandle.set(handle, member);
    const emailLocal = member.email.split("@")[0]?.trim().toLowerCase();
    if (emailLocal && !byHandle.has(emailLocal)) byHandle.set(emailLocal, member);
  }
  return byHandle;
}

/** Resolve `@handles` in comment text against workspace members (case-insensitive). */
export function parseMemberMentions(body: string, members: MentionableMember[]): MentionMatch[] {
  const lookup = buildMentionLookup(members);
  const matches: MentionMatch[] = [];
  const seen = new Set<string>();
  const codeRanges = markdownCodeRanges(body);
  for (const match of body.matchAll(MENTION_TOKEN)) {
    const handle = match[1];
    if (!handle) continue;
    const start = match.index ?? 0;
    if (codeRanges.some((range) => start >= range.start && start < range.end)) continue;
    const member = lookup.get(handle.toLowerCase());
    if (!member || seen.has(member.userId)) continue;
    seen.add(member.userId);
    matches.push({
      userId: member.userId,
      handle: mentionHandleForMember(member),
      start,
      end: start + match[0].length,
    });
  }
  return matches;
}

export function filterMentionCandidates(
  members: MentionableMember[],
  query: string,
  excludeUserIds: string[] = [],
) {
  const q = query.trim().toLowerCase();
  const excluded = new Set(excludeUserIds);
  return members
    .filter((member) => !excluded.has(member.userId))
    .filter((member) => {
      if (!q) return true;
      const handle = mentionHandleForMember(member).toLowerCase();
      return (
        handle.includes(q) ||
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q)
      );
    })
    .slice(0, 8);
}

/** Detect an active `@query` token at the caret for autocomplete. */
export function activeMentionQuery(value: string, caret: number) {
  if (isInsideMarkdownCode(Math.max(0, caret - 1), value) || isInsideMarkdownCode(caret, value)) {
    return null;
  }
  const before = value.slice(0, caret);
  const match = before.match(/(^|[\s([{])@([A-Za-z0-9._-]*)$/);
  if (!match) return null;
  const query = match[2] ?? "";
  const start = before.length - query.length - 1;
  if (isInsideMarkdownCode(start, value)) return null;
  return { query, start, end: caret };
}

export type BodySegment =
  | { type: "text"; value: string; start: number }
  | { type: "mention"; value: string; handle: string; userId?: string; start: number };

/** Split body into plain text and mention segments for rendering. */
export function segmentCommentBody(body: string, members: MentionableMember[] = []): BodySegment[] {
  const lookup = buildMentionLookup(members);
  const segments: BodySegment[] = [];
  const codeRanges = markdownCodeRanges(body);
  let cursor = 0;
  for (const match of body.matchAll(MENTION_TOKEN)) {
    const full = match[0];
    const handle = match[1] ?? "";
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({ type: "text", value: body.slice(cursor, start), start: cursor });
    }
    if (codeRanges.some((range) => start >= range.start && start < range.end)) {
      segments.push({ type: "text", value: full, start });
      cursor = start + full.length;
      continue;
    }
    const member = lookup.get(handle.toLowerCase());
    segments.push({
      type: "mention",
      value: full,
      handle: member ? mentionHandleForMember(member) : handle,
      userId: member?.userId,
      start,
    });
    cursor = start + full.length;
  }
  if (cursor < body.length) {
    segments.push({ type: "text", value: body.slice(cursor), start: cursor });
  }
  return segments;
}

export const MAX_COMMENT_BODY_LENGTH = 8_000;

export function normalizeCommentBody(body: string) {
  return body.replace(/\r\n/g, "\n").trim();
}
