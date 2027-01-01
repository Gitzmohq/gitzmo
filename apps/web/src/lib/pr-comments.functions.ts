import {
  canCommentDiscussion,
  canViewDiscussion,
  principalFromMembership,
  requireOrgPermission,
} from "@gitzmo/auth";
import { createId } from "@gitzmo/core";
import { type DbTransaction, forOrg, withOrgRls } from "@gitzmo/db";
import {
  notification,
  prThreadComment,
  prThreadMention,
  pullRequest,
  repo,
  user,
} from "@gitzmo/db/schema";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";
import {
  MAX_COMMENT_BODY_LENGTH,
  type MentionableMember,
  normalizeCommentBody,
  parseMemberMentions,
} from "./pr-mentions";
import { notificationTargetsForComment } from "./pr-notification-targets";
import {
  buildCommentTree,
  canReplyAtDepth,
  commentDepth,
  MAX_COMMENT_TREE_DEPTH,
} from "./pr-thread-tree";

async function requireSessionMembership(orgId: string) {
  if (!isAuthConfigured()) throw new Error("Auth is not configured");
  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  if (!session) throw new Error("Unauthorized");
  await getAuth().api.setActiveOrganization({
    headers,
    body: { organizationId: orgId },
  });
  const org = await getAuth().api.getFullOrganization({ headers });
  if (!org || org.id !== orgId) throw new Error("Organization not found");
  const membership = org.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  if (!membership) throw new Error("Forbidden");
  return { session, org, membership, headers };
}

function assertDiscussionView(orgId: string, role: string) {
  if (!canViewDiscussion(role)) throw new Error("Forbidden");
  requireOrgPermission(
    principalFromMembership({ userId: "check", orgId, role }),
    { resource: "discussion", action: "view" },
    orgId,
  );
}

function assertDiscussionComment(orgId: string, role: string) {
  if (!canCommentDiscussion(role)) throw new Error("Forbidden");
  requireOrgPermission(
    principalFromMembership({ userId: "check", orgId, role }),
    { resource: "discussion", action: "comment" },
    orgId,
  );
}

function membersFromOrg(org: {
  members?: Array<{
    userId: string;
    user?: { name?: string | null; email?: string | null; image?: string | null };
  }>;
}): MentionableMember[] {
  return (org.members ?? [])
    .map((member) => ({
      userId: member.userId,
      name: member.user?.name?.trim() || "",
      email: member.user?.email?.trim() || "",
      image: member.user?.image ?? null,
    }))
    .filter((member) => Boolean(member.userId) && Boolean(member.email));
}

async function loadPullContext(
  tx: DbTransaction,
  orgId: string,
  repoId: string,
  pullNumber: number,
) {
  const repos = await tx
    .select({
      id: repo.id,
      fullName: repo.fullName,
      orgId: repo.orgId,
    })
    .from(repo)
    .where(and(forOrg(repo, orgId), eq(repo.id, repoId)))
    .limit(1);
  const repoRow = repos[0];
  if (!repoRow) throw new Error("Repo not found");

  const prs = await tx
    .select({
      id: pullRequest.id,
      number: pullRequest.number,
      title: pullRequest.title,
      orgId: pullRequest.orgId,
      repoId: pullRequest.repoId,
    })
    .from(pullRequest)
    .where(
      and(
        forOrg(pullRequest, orgId),
        eq(pullRequest.repoId, repoId),
        eq(pullRequest.number, pullNumber),
      ),
    )
    .limit(1);
  const prRow = prs[0];
  if (!prRow) throw new Error("Pull request not found");
  return { repoRow, prRow };
}

function commentHref(options: {
  orgSlug: string;
  repoId: string;
  pullNumber: number;
  commentId: string;
}) {
  return `/${options.orgSlug}/repos/${options.repoId}/pulls/${options.pullNumber}#comment-${options.commentId}`;
}

export type PrThreadCommentView = {
  id: string;
  parentId: string | null;
  body: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  author: {
    userId: string;
    name: string;
    email: string;
    image: string | null;
  };
  mentionUserIds: string[];
  canEdit: boolean;
  canDelete: boolean;
  canReply: boolean;
  depth: number;
};

export type PrThreadView = {
  comment: PrThreadCommentView;
  depth: number;
  replies: PrThreadView[];
};

function toCommentView(
  row: {
    id: string;
    parentId: string | null;
    body: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    authorUserId: string;
    authorName: string | null;
    authorEmail: string | null;
    authorImage: string | null;
  },
  mentionUserIds: string[],
  viewerUserId: string,
  depth: number,
): PrThreadCommentView {
  const deleted = Boolean(row.deletedAt);
  return {
    id: row.id,
    parentId: row.parentId,
    body: deleted ? "" : row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
    author: {
      userId: row.authorUserId,
      name: row.authorName?.trim() || row.authorEmail?.trim() || "Member",
      email: row.authorEmail ?? "",
      image: row.authorImage,
    },
    mentionUserIds,
    canEdit: !deleted && row.authorUserId === viewerUserId,
    canDelete: !deleted && row.authorUserId === viewerUserId,
    canReply: !deleted && canReplyAtDepth(depth),
    depth,
  };
}

export const listPrThreadComments = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string; pullNumber: number }) => input)
  .handler(async ({ data }) => {
    const { session, membership, org } = await requireSessionMembership(data.orgId);
    assertDiscussionView(data.orgId, membership.role);
    const members = membersFromOrg(org);
    const db = getDb();

    return withOrgRls(db, data.orgId, async (tx) => {
      const { prRow } = await loadPullContext(tx, data.orgId, data.repoId, data.pullNumber);
      const rows = await tx
        .select({
          id: prThreadComment.id,
          parentId: prThreadComment.parentId,
          body: prThreadComment.body,
          createdAt: prThreadComment.createdAt,
          updatedAt: prThreadComment.updatedAt,
          deletedAt: prThreadComment.deletedAt,
          authorUserId: prThreadComment.authorUserId,
          authorName: user.name,
          authorEmail: user.email,
          authorImage: user.image,
        })
        .from(prThreadComment)
        .innerJoin(user, eq(user.id, prThreadComment.authorUserId))
        .where(
          and(forOrg(prThreadComment, data.orgId), eq(prThreadComment.pullRequestId, prRow.id)),
        )
        .orderBy(asc(prThreadComment.createdAt));

      const commentIds = rows.map((row) => row.id);
      const mentionRows =
        commentIds.length === 0
          ? []
          : await tx
              .select({
                commentId: prThreadMention.commentId,
                mentionedUserId: prThreadMention.mentionedUserId,
              })
              .from(prThreadMention)
              .where(
                and(
                  forOrg(prThreadMention, data.orgId),
                  inArray(prThreadMention.commentId, commentIds),
                ),
              );

      const mentionsByComment = new Map<string, string[]>();
      for (const mention of mentionRows) {
        const list = mentionsByComment.get(mention.commentId) ?? [];
        list.push(mention.mentionedUserId);
        mentionsByComment.set(mention.commentId, list);
      }

      const byId = new Map(rows.map((row) => [row.id, { parentId: row.parentId }]));
      const views = rows.map((row) =>
        toCommentView(
          row,
          mentionsByComment.get(row.id) ?? [],
          session.user.id,
          commentDepth(row.id, byId),
        ),
      );
      const threads = buildCommentTree(views) as PrThreadView[];

      return {
        threads,
        members,
        currentUserId: session.user.id,
        canComment: canCommentDiscussion(membership.role),
      };
    });
  });

export const createPrThreadComment = createServerFn({ method: "POST" })
  .validator(
    (input: {
      orgId: string;
      orgSlug: string;
      repoId: string;
      pullNumber: number;
      body: string;
      parentId?: string | null;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { session, membership, org } = await requireSessionMembership(data.orgId);
    assertDiscussionComment(data.orgId, membership.role);

    const body = normalizeCommentBody(data.body);
    if (!body) throw new Error("Comment cannot be empty");
    if (body.length > MAX_COMMENT_BODY_LENGTH) {
      throw new Error(`Comment must be ${MAX_COMMENT_BODY_LENGTH} characters or fewer`);
    }

    const members = membersFromOrg(org);
    const mentions = parseMemberMentions(body, members).filter(
      (mention) => mention.userId !== session.user.id,
    );
    const db = getDb();
    const now = new Date();
    const commentId = createId("prtc");

    await withOrgRls(db, data.orgId, async (tx) => {
      const { repoRow, prRow } = await loadPullContext(
        tx,
        data.orgId,
        data.repoId,
        data.pullNumber,
      );

      const parentId: string | null = data.parentId ?? null;
      let parentAuthorUserId: string | null = null;
      if (parentId) {
        const parents = await tx
          .select({
            id: prThreadComment.id,
            parentId: prThreadComment.parentId,
            pullRequestId: prThreadComment.pullRequestId,
            deletedAt: prThreadComment.deletedAt,
            authorUserId: prThreadComment.authorUserId,
          })
          .from(prThreadComment)
          .where(and(forOrg(prThreadComment, data.orgId), eq(prThreadComment.id, parentId)))
          .limit(1);
        const parent = parents[0];
        if (!parent || parent.pullRequestId !== prRow.id) {
          throw new Error("Parent comment not found");
        }
        if (parent.deletedAt) {
          throw new Error("Cannot reply to a deleted comment");
        }
        parentAuthorUserId = parent.authorUserId;

        const threadRows = await tx
          .select({
            id: prThreadComment.id,
            parentId: prThreadComment.parentId,
          })
          .from(prThreadComment)
          .where(
            and(forOrg(prThreadComment, data.orgId), eq(prThreadComment.pullRequestId, prRow.id)),
          );
        const byId = new Map(threadRows.map((row) => [row.id, { parentId: row.parentId }]));
        const parentDepth = commentDepth(parent.id, byId);
        if (!canReplyAtDepth(parentDepth)) {
          throw new Error(`Replies can nest up to ${MAX_COMMENT_TREE_DEPTH} levels`);
        }
      }

      await tx.insert(prThreadComment).values({
        id: commentId,
        orgId: data.orgId,
        repoId: repoRow.id,
        pullRequestId: prRow.id,
        parentId,
        authorUserId: session.user.id,
        body,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });

      if (mentions.length > 0) {
        await tx.insert(prThreadMention).values(
          mentions.map((mention) => ({
            id: createId("prtcm"),
            orgId: data.orgId,
            commentId,
            mentionedUserId: mention.userId,
            createdAt: now,
          })),
        );
      }

      const targets = notificationTargetsForComment({
        actorUserId: session.user.id,
        parentAuthorUserId,
        mentionedUserIds: mentions.map((mention) => mention.userId),
      });
      if (targets.length > 0) {
        const actorName = session.user.name?.trim() || session.user.email;
        const href = commentHref({
          orgSlug: data.orgSlug,
          repoId: data.repoId,
          pullNumber: data.pullNumber,
          commentId,
        });
        await tx.insert(notification).values(
          targets.map((target) => ({
            id: createId("ntf"),
            orgId: data.orgId,
            userId: target.userId,
            actorUserId: session.user.id,
            type: target.type,
            title:
              target.type === "pr_reply"
                ? `${actorName} replied to your comment`
                : `${actorName} mentioned you`,
            body: `On ${repoRow.fullName}#${prRow.number}: ${body.slice(0, 140)}`,
            href,
            pullRequestId: prRow.id,
            commentId,
            readAt: null,
            createdAt: now,
          })),
        );
      }
    });

    return { id: commentId };
  });

export const updatePrThreadComment = createServerFn({ method: "POST" })
  .validator(
    (input: {
      orgId: string;
      orgSlug: string;
      repoId: string;
      pullNumber: number;
      commentId: string;
      body: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { session, membership, org } = await requireSessionMembership(data.orgId);
    assertDiscussionComment(data.orgId, membership.role);

    const body = normalizeCommentBody(data.body);
    if (!body) throw new Error("Comment cannot be empty");
    if (body.length > MAX_COMMENT_BODY_LENGTH) {
      throw new Error(`Comment must be ${MAX_COMMENT_BODY_LENGTH} characters or fewer`);
    }

    const members = membersFromOrg(org);
    const mentions = parseMemberMentions(body, members).filter(
      (mention) => mention.userId !== session.user.id,
    );
    const db = getDb();
    const now = new Date();

    await withOrgRls(db, data.orgId, async (tx) => {
      const { repoRow, prRow } = await loadPullContext(
        tx,
        data.orgId,
        data.repoId,
        data.pullNumber,
      );
      const rows = await tx
        .select()
        .from(prThreadComment)
        .where(and(forOrg(prThreadComment, data.orgId), eq(prThreadComment.id, data.commentId)))
        .limit(1);
      const existing = rows[0];
      if (!existing || existing.pullRequestId !== prRow.id) {
        throw new Error("Comment not found");
      }
      if (existing.authorUserId !== session.user.id) throw new Error("Forbidden");
      if (existing.deletedAt) throw new Error("Comment was deleted");

      const previousMentions = await tx
        .select({ mentionedUserId: prThreadMention.mentionedUserId })
        .from(prThreadMention)
        .where(
          and(forOrg(prThreadMention, data.orgId), eq(prThreadMention.commentId, data.commentId)),
        );
      const previousIds = new Set(previousMentions.map((row) => row.mentionedUserId));
      const newMentions = mentions.filter((mention) => !previousIds.has(mention.userId));

      await tx
        .update(prThreadComment)
        .set({ body, updatedAt: now })
        .where(and(forOrg(prThreadComment, data.orgId), eq(prThreadComment.id, data.commentId)));

      await tx
        .delete(prThreadMention)
        .where(
          and(forOrg(prThreadMention, data.orgId), eq(prThreadMention.commentId, data.commentId)),
        );

      if (mentions.length > 0) {
        await tx.insert(prThreadMention).values(
          mentions.map((mention) => ({
            id: createId("prtcm"),
            orgId: data.orgId,
            commentId: data.commentId,
            mentionedUserId: mention.userId,
            createdAt: now,
          })),
        );
      }

      if (newMentions.length > 0) {
        const actorName = session.user.name?.trim() || session.user.email;
        const href = commentHref({
          orgSlug: data.orgSlug,
          repoId: data.repoId,
          pullNumber: data.pullNumber,
          commentId: data.commentId,
        });
        await tx.insert(notification).values(
          newMentions.map((mention) => ({
            id: createId("ntf"),
            orgId: data.orgId,
            userId: mention.userId,
            actorUserId: session.user.id,
            type: "pr_mention",
            title: `${actorName} mentioned you`,
            body: `On ${repoRow.fullName}#${prRow.number}: ${body.slice(0, 140)}`,
            href,
            pullRequestId: prRow.id,
            commentId: data.commentId,
            readAt: null,
            createdAt: now,
          })),
        );
      }
    });

    return { ok: true as const };
  });

export const deletePrThreadComment = createServerFn({ method: "POST" })
  .validator(
    (input: { orgId: string; repoId: string; pullNumber: number; commentId: string }) => input,
  )
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    assertDiscussionComment(data.orgId, membership.role);
    const db = getDb();
    const now = new Date();

    await withOrgRls(db, data.orgId, async (tx) => {
      const { prRow } = await loadPullContext(tx, data.orgId, data.repoId, data.pullNumber);
      const rows = await tx
        .select()
        .from(prThreadComment)
        .where(and(forOrg(prThreadComment, data.orgId), eq(prThreadComment.id, data.commentId)))
        .limit(1);
      const existing = rows[0];
      if (!existing || existing.pullRequestId !== prRow.id) {
        throw new Error("Comment not found");
      }
      if (existing.authorUserId !== session.user.id) throw new Error("Forbidden");
      if (existing.deletedAt) return;

      await tx
        .update(prThreadComment)
        .set({ deletedAt: now, updatedAt: now, body: "" })
        .where(and(forOrg(prThreadComment, data.orgId), eq(prThreadComment.id, data.commentId)));
    });

    return { ok: true as const };
  });

export const listOrgMentionMembers = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { membership, org } = await requireSessionMembership(data.orgId);
    assertDiscussionView(data.orgId, membership.role);
    return membersFromOrg(org);
  });

export type NotificationView = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string | null;
  readAt: Date | null;
  createdAt: Date;
  actor: { userId: string | null; name: string; email: string; image: string | null } | null;
};

export const listNotifications = createServerFn({ method: "GET" })
  .validator(
    (input: { orgId: string; limit?: number; filter?: "all" | "unread" | "read" }) => input,
  )
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    assertDiscussionView(data.orgId, membership.role);
    const limit = Math.min(Math.max(data.limit ?? 20, 1), 100);
    const filter = data.filter ?? "all";
    const db = getDb();

    return withOrgRls(db, data.orgId, async (tx) => {
      const filters = [forOrg(notification, data.orgId), eq(notification.userId, session.user.id)];
      if (filter === "unread") filters.push(isNull(notification.readAt));
      if (filter === "read") filters.push(isNotNull(notification.readAt));

      const rows = await tx
        .select({
          id: notification.id,
          type: notification.type,
          title: notification.title,
          body: notification.body,
          href: notification.href,
          readAt: notification.readAt,
          createdAt: notification.createdAt,
          actorUserId: notification.actorUserId,
          actorName: user.name,
          actorEmail: user.email,
          actorImage: user.image,
        })
        .from(notification)
        .leftJoin(user, eq(user.id, notification.actorUserId))
        .where(and(...filters))
        .orderBy(desc(notification.createdAt))
        .limit(limit);

      const unreadCountRows = await tx
        .select({ id: notification.id })
        .from(notification)
        .where(
          and(
            forOrg(notification, data.orgId),
            eq(notification.userId, session.user.id),
            isNull(notification.readAt),
          ),
        )
        .limit(100);

      const items: NotificationView[] = rows.map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        href: row.href,
        readAt: row.readAt,
        createdAt: row.createdAt,
        actor: row.actorUserId
          ? {
              userId: row.actorUserId,
              name: row.actorName?.trim() || row.actorEmail?.trim() || "Member",
              email: row.actorEmail ?? "",
              image: row.actorImage,
            }
          : null,
      }));

      return {
        items,
        unreadCount: unreadCountRows.length,
      };
    });
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; notificationIds?: string[] }) => input)
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    assertDiscussionView(data.orgId, membership.role);
    const db = getDb();
    const now = new Date();

    await withOrgRls(db, data.orgId, async (tx) => {
      const filters = [
        forOrg(notification, data.orgId),
        eq(notification.userId, session.user.id),
        isNull(notification.readAt),
      ];
      if (data.notificationIds && data.notificationIds.length > 0) {
        filters.push(inArray(notification.id, data.notificationIds));
      }
      await tx
        .update(notification)
        .set({ readAt: now })
        .where(and(...filters));
    });

    return { ok: true as const };
  });
