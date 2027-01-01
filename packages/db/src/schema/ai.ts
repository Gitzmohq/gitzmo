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

/** Org-level BYOK AI provider settings. API key stored as envelope-encrypted blob only. */
export const orgAiSettings = pgTable(
  "org_ai_settings",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    /** Optional base URL for openai-compatible providers. */
    baseUrl: text("base_url"),
    /** Envelope-encrypted API key (serializeEncryptedBlob). Never select for client responses. */
    encryptedApiKey: text("encrypted_api_key").notNull(),
    keyKekId: text("key_kek_id").notNull(),
    /** Set when a server-side connection test succeeds. Cleared when the key changes. */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    /** Last connection-test failure message (never includes the key). Cleared on success. */
    lastVerificationError: text("last_verification_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("org_ai_settings_org_id_uidx").on(table.orgId)],
);

/** Per-repository AI review behaviour. */
export const repoReviewSettings = pgTable(
  "repo_review_settings",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull().default(true),
    /** JSON array of ignore path globs. */
    ignorePaths: text("ignore_paths").notNull().default("[]"),
    /** low | medium | high */
    strictness: text("strictness").notNull().default("medium"),
    /** When false, skip draft PRs on webhook triggers. */
    reviewDrafts: boolean("review_drafts").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("repo_review_settings_repo_id_uidx").on(table.repoId),
    uniqueIndex("repo_review_settings_org_repo_uidx").on(table.orgId, table.repoId),
  ],
);

/** Gitzmo AI review run history (not synced GitHub reviews). */
export const aiReviewRun = pgTable(
  "ai_review_run",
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
    pullNumber: integer("pull_number").notNull(),
    headSha: text("head_sha").notNull(),
    /** queued | running | completed | failed | skipped */
    status: text("status").notNull().default("queued"),
    /** success | failure | neutral | cancelled — check-run style outcome when completed */
    outcome: text("outcome"),
    summary: text("summary"),
    /** JSON findings array (path, line, severity, message, suggestion?). */
    findingsJson: text("findings_json"),
    findingCount: integer("finding_count").notNull().default(0),
    checkRunGithubId: text("check_run_github_id"),
    /** webhook | mention | manual */
    trigger: text("trigger").notNull().default("webhook"),
    error: text("error"),
    /** Why a run was skipped (e.g. ai_key_unverified). */
    skipReason: text("skip_reason"),
    promptTokens: integer("prompt_tokens"),
    completionTokens: integer("completion_tokens"),
    estimatedCostUsd: doublePrecision("estimated_cost_usd"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ai_review_run_repo_pr_idx").on(table.repoId, table.pullNumber),
    index("ai_review_run_org_created_idx").on(table.orgId, table.createdAt),
    index("ai_review_run_org_status_created_idx").on(table.orgId, table.status, table.createdAt),
  ],
);
