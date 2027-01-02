import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization } from "./auth";

export const githubInstallation = pgTable(
  "github_installation",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    installationId: text("installation_id").notNull(),
    accountLogin: text("account_login").notNull(),
    accountId: text("account_id"),
    accountType: text("account_type").notNull(),
    repositorySelection: text("repository_selection"),
    permissions: text("permissions"),
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    uninstalledAt: timestamp("uninstalled_at", { withTimezone: true }),
    /** Envelope-encrypted installation token cache (optional). */
    encryptedToken: text("encrypted_token"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    tokenKekId: text("token_kek_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("github_installation_installation_id_uidx").on(table.installationId)],
);

export const repo = pgTable(
  "repo",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    installationId: text("installation_id").references(() => githubInstallation.id, {
      onDelete: "set null",
    }),
    githubId: text("github_id").notNull(),
    fullName: text("full_name").notNull(),
    name: text("name"),
    private: boolean("private").notNull().default(false),
    defaultBranch: text("default_branch").notNull().default("main"),
    htmlUrl: text("html_url"),
    enabled: boolean("enabled").notNull().default(true),
    syncStatus: text("sync_status").notNull().default("idle"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    /** Set when a `code.bugscan` job finishes successfully (manual / on-demand only). */
    lastBugScanAt: timestamp("last_bug_scan_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("repo_org_github_id_uidx").on(table.orgId, table.githubId),
    uniqueIndex("repo_org_full_name_uidx").on(table.orgId, table.fullName),
  ],
);

export const pullRequest = pgTable(
  "pull_request",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    githubId: text("github_id").notNull(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    state: text("state").notNull(),
    draft: boolean("draft").notNull().default(false),
    authorLogin: text("author_login"),
    authorIsBot: boolean("author_is_bot").notNull().default(false),
    authorAvatarUrl: text("author_avatar_url"),
    additions: integer("additions"),
    deletions: integer("deletions"),
    labelsJson: text("labels_json").notNull().default("[]"),
    headSha: text("head_sha"),
    baseRef: text("base_ref"),
    headRef: text("head_ref"),
    htmlUrl: text("html_url"),
    checksStatus: text("checks_status").notNull().default("unknown"),
    githubCreatedAt: timestamp("github_created_at", { withTimezone: true }),
    githubUpdatedAt: timestamp("github_updated_at", { withTimezone: true }),
    mergedAt: timestamp("merged_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pull_request_repo_github_id_uidx").on(table.repoId, table.githubId),
    uniqueIndex("pull_request_repo_number_uidx").on(table.repoId, table.number),
    index("pull_request_org_state_updated_idx").on(table.orgId, table.state, table.githubUpdatedAt),
    index("pull_request_org_author_idx").on(table.orgId, table.authorLogin),
  ],
);

export const gitCommit = pgTable(
  "git_commit",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    pullRequestId: text("pull_request_id").references(() => pullRequest.id, {
      onDelete: "set null",
    }),
    sha: text("sha").notNull(),
    message: text("message"),
    authorLogin: text("author_login"),
    authorName: text("author_name"),
    authoredAt: timestamp("authored_at", { withTimezone: true }),
    htmlUrl: text("html_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("git_commit_repo_sha_uidx").on(table.repoId, table.sha),
    index("git_commit_repo_authored_idx").on(table.repoId, table.authoredAt),
    index("git_commit_org_authored_idx").on(table.orgId, table.authoredAt),
  ],
);

export const pullRequestReview = pgTable(
  "pull_request_review",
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
    githubId: text("github_id").notNull(),
    state: text("state").notNull(),
    authorLogin: text("author_login"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    htmlUrl: text("html_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pull_request_review_github_id_uidx").on(table.githubId),
    index("pull_request_review_org_submitted_idx").on(table.orgId, table.submittedAt),
    index("pull_request_review_repo_submitted_idx").on(table.repoId, table.submittedAt),
  ],
);

export const githubComment = pgTable(
  "github_comment",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    pullRequestId: text("pull_request_id").references(() => pullRequest.id, {
      onDelete: "cascade",
    }),
    githubId: text("github_id").notNull(),
    kind: text("kind").notNull(),
    authorLogin: text("author_login"),
    path: text("path"),
    line: integer("line"),
    githubCreatedAt: timestamp("github_created_at", { withTimezone: true }),
    githubUpdatedAt: timestamp("github_updated_at", { withTimezone: true }),
    htmlUrl: text("html_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("github_comment_kind_github_id_uidx").on(table.kind, table.githubId),
    index("github_comment_org_created_idx").on(table.orgId, table.githubCreatedAt),
    index("github_comment_repo_created_idx").on(table.repoId, table.githubCreatedAt),
    index("github_comment_pr_created_idx").on(table.pullRequestId, table.githubCreatedAt),
  ],
);

export const checkRun = pgTable(
  "check_run",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    githubId: text("github_id").notNull(),
    name: text("name").notNull(),
    status: text("status").notNull(),
    conclusion: text("conclusion"),
    headSha: text("head_sha"),
    htmlUrl: text("html_url"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("check_run_repo_github_id_uidx").on(table.repoId, table.githubId),
    index("check_run_repo_head_sha_idx").on(table.repoId, table.headSha),
    index("check_run_org_completed_idx").on(table.orgId, table.completedAt),
  ],
);

export const workflowRun = pgTable(
  "workflow_run",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    githubId: text("github_id").notNull(),
    name: text("name"),
    status: text("status").notNull(),
    conclusion: text("conclusion"),
    headSha: text("head_sha"),
    event: text("event"),
    htmlUrl: text("html_url"),
    runNumber: integer("run_number"),
    githubCreatedAt: timestamp("github_created_at", { withTimezone: true }),
    githubUpdatedAt: timestamp("github_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("workflow_run_repo_github_id_uidx").on(table.repoId, table.githubId),
    index("workflow_run_repo_created_idx").on(table.repoId, table.githubCreatedAt),
    index("workflow_run_org_created_idx").on(table.orgId, table.githubCreatedAt),
    index("workflow_run_repo_name_created_idx").on(table.repoId, table.name, table.githubCreatedAt),
  ],
);

/** One-time signed install bridge state (also verified via HMAC). */
export const githubInstallState = pgTable(
  "github_install_state",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    nonce: text("nonce").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("github_install_state_nonce_uidx").on(table.nonce)],
);
