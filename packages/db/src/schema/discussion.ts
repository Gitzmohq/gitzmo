import { index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { organization, user } from "./auth";
import { pullRequest, repo } from "./github";

/**
 * Workspace-member discussion comments on a synced pull request.
 * `parentId` is null for top-level comments; replies may nest via parent_id chains.
 */
export const prThreadComment = pgTable(
  "pr_thread_comment",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    pullRequestId: text("pull_request_id")
      .notNull()
      .references(() => pullRequest.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("pr_thread_comment_org_pr_created_idx").on(
      table.orgId,
      table.pullRequestId,
      table.createdAt,
    ),
    index("pr_thread_comment_org_parent_idx").on(table.orgId, table.parentId),
    index("pr_thread_comment_org_author_idx").on(table.orgId, table.authorUserId),
  ],
);

/** Resolved @mentions inside a PR thread comment. */
export const prThreadMention = pgTable(
  "pr_thread_mention",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    commentId: text("comment_id")
      .notNull()
      .references(() => prThreadComment.id, { onDelete: "cascade" }),
    mentionedUserId: text("mentioned_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pr_thread_mention_comment_user_uidx").on(table.commentId, table.mentionedUserId),
    index("pr_thread_mention_org_user_idx").on(table.orgId, table.mentionedUserId),
  ],
);

/**
 * Lightweight in-app notifications (mention alerts, etc.).
 * Recipients are org members; RLS is scoped by org_id.
 */
export const notification = pgTable(
  "notification",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    href: text("href"),
    pullRequestId: text("pull_request_id").references(() => pullRequest.id, {
      onDelete: "set null",
    }),
    commentId: text("comment_id").references(() => prThreadComment.id, { onDelete: "set null" }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("notification_org_user_created_idx").on(table.orgId, table.userId, table.createdAt),
    index("notification_org_user_unread_idx").on(table.orgId, table.userId, table.readAt),
  ],
);
