import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization } from "./auth";
import { pullRequest, repo } from "./github";

/** Resumable analytics sync / backfill cursor. repoId null means org-wide. */
export const analyticsSyncCursor = pgTable(
  "analytics_sync_cursor",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id").references(() => repo.id, { onDelete: "cascade" }),
    cursorKey: text("cursor_key").notNull(),
    cursorValue: text("cursor_value").notNull().default(""),
    /** idle | running | error */
    status: text("status").notNull().default("idle"),
    progressJson: text("progress_json"),
    error: text("error"),
    coveredFrom: timestamp("covered_from", { withTimezone: true }),
    coveredTo: timestamp("covered_to", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("analytics_sync_cursor_org_repo_key_uidx")
      .on(table.orgId, table.repoId, table.cursorKey)
      .where(sql`${table.repoId} is not null`),
    uniqueIndex("analytics_sync_cursor_org_key_uidx")
      .on(table.orgId, table.cursorKey)
      .where(sql`${table.repoId} is null`),
    index("analytics_sync_cursor_org_status_idx").on(table.orgId, table.status),
  ],
);

/** Timeline events used to compute review and merge metrics. */
export const pullRequestEvent = pgTable(
  "pull_request_event",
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
    /**
     * ready_for_review | review_requested | reviewed | approved |
     * changes_requested | merged | closed | opened | synchronize
     */
    eventType: text("event_type").notNull(),
    actorLogin: text("actor_login"),
    payloadJson: text("payload_json"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    githubEventId: text("github_event_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pull_request_event_org_github_event_uidx")
      .on(table.orgId, table.githubEventId)
      .where(sql`${table.githubEventId} is not null`),
    uniqueIndex("pull_request_event_pr_type_at_actor_uidx").on(
      table.pullRequestId,
      table.eventType,
      table.occurredAt,
      table.actorLogin,
    ),
    index("pull_request_event_pr_occurred_idx").on(table.pullRequestId, table.occurredAt),
    index("pull_request_event_repo_occurred_idx").on(table.repoId, table.occurredAt),
  ],
);

/** Precomputed per-PR cycle time and review stats. */
export const pullRequestMetric = pgTable(
  "pull_request_metric",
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
    authorLogin: text("author_login"),
    authorIsBot: boolean("author_is_bot").notNull().default(false),
    additions: integer("additions").notNull().default(0),
    deletions: integer("deletions").notNull().default(0),
    labelsJson: text("labels_json").notNull().default("[]"),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    firstHumanReviewAt: timestamp("first_human_review_at", { withTimezone: true }),
    firstApprovalAt: timestamp("first_approval_at", { withTimezone: true }),
    mergedAt: timestamp("merged_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    timeToFirstHumanReviewSeconds: integer("time_to_first_human_review_seconds"),
    timeToFirstApprovalSeconds: integer("time_to_first_approval_seconds"),
    timeToMergeSeconds: integer("time_to_merge_seconds"),
    humanReviewCount: integer("human_review_count").notNull().default(0),
    changesRequestedCount: integer("changes_requested_count").notNull().default(0),
    botReviewCount: integer("bot_review_count").notNull().default(0),
    ciFailureCount: integer("ci_failure_count").notNull().default(0),
    gitzmoAiReviewCount: integer("gitzmo_ai_review_count").notNull().default(0),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pull_request_metric_pull_request_id_uidx").on(table.pullRequestId),
    index("pull_request_metric_org_repo_idx").on(table.orgId, table.repoId),
    index("pull_request_metric_repo_merged_idx").on(table.repoId, table.mergedAt),
    index("pull_request_metric_org_ready_idx").on(table.orgId, table.readyAt),
    index("pull_request_metric_repo_ready_idx").on(table.repoId, table.readyAt),
  ],
);

/** Daily repo rollup. `day` is YYYY-MM-DD in UTC. */
export const analyticsDaily = pgTable(
  "analytics_daily",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    commitsCount: integer("commits_count").notNull().default(0),
    prsOpened: integer("prs_opened").notNull().default(0),
    prsMerged: integer("prs_merged").notNull().default(0),
    prsClosed: integer("prs_closed").notNull().default(0),
    activeContributors: integer("active_contributors").notNull().default(0),
    additions: integer("additions").notNull().default(0),
    deletions: integer("deletions").notNull().default(0),
    reviewsCount: integer("reviews_count").notNull().default(0),
    commentsCount: integer("comments_count").notNull().default(0),
    aiReviews: integer("ai_reviews").notNull().default(0),
    aiFindings: integer("ai_findings").notNull().default(0),
    aiCostUsd: doublePrecision("ai_cost_usd").notNull().default(0),
    bugsOpened: integer("bugs_opened").notNull().default(0),
    bugsResolved: integer("bugs_resolved").notNull().default(0),
    ciSuccesses: integer("ci_successes").notNull().default(0),
    ciFailures: integer("ci_failures").notNull().default(0),
    ciDurationSeconds: integer("ci_duration_seconds").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("analytics_daily_repo_day_uidx").on(table.repoId, table.day),
    index("analytics_daily_org_day_idx").on(table.orgId, table.day),
  ],
);

/** Deduped contributor identity for bot filtering and author matching. */
export const contributorIdentity = pgTable(
  "contributor_identity",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    githubLogin: text("github_login"),
    email: text("email"),
    displayName: text("display_name"),
    isBot: boolean("is_bot").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("contributor_identity_org_login_uidx")
      .on(table.orgId, table.githubLogin)
      .where(sql`${table.githubLogin} is not null`),
    uniqueIndex("contributor_identity_org_email_uidx")
      .on(table.orgId, table.email)
      .where(sql`${table.email} is not null`),
  ],
);
