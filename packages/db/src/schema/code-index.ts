import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization } from "./auth";
import { pullRequest, repo } from "./github";

/** Indexed snapshot of a repository at a commit. */
export const codeSnapshot = pgTable(
  "code_snapshot",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    commitSha: text("commit_sha").notNull(),
    /** default | historical | pull_request */
    kind: text("kind").notNull().default("default"),
    parserVersion: text("parser_version").notNull(),
    /** queued | running | ready | partial | error */
    status: text("status").notNull().default("queued"),
    progressJson: text("progress_json"),
    fileCount: integer("file_count").notNull().default(0),
    dependencyCount: integer("dependency_count").notNull().default(0),
    cycleCount: integer("cycle_count").notNull().default(0),
    skippedFileCount: integer("skipped_file_count").notNull().default(0),
    healthGrade: text("health_grade"),
    healthScore: integer("health_score"),
    healthComponentsJson: text("health_components_json"),
    error: text("error"),
    indexedAt: timestamp("indexed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("code_snapshot_repo_commit_parser_uidx").on(
      table.repoId,
      table.commitSha,
      table.parserVersion,
    ),
    index("code_snapshot_org_repo_status_idx").on(table.orgId, table.repoId, table.status),
    index("code_snapshot_repo_indexed_idx").on(table.repoId, table.indexedAt),
  ],
);

/** Cached parse result keyed by blob SHA so unchanged files are not reparsed. */
export const codeBlobAnalysis = pgTable(
  "code_blob_analysis",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    blobSha: text("blob_sha").notNull(),
    language: text("language"),
    parserVersion: text("parser_version").notNull(),
    importsJson: jsonb("imports_json").notNull(),
    exportsJson: jsonb("exports_json").notNull(),
    loc: integer("loc"),
    functionCount: integer("function_count"),
    cyclomaticComplexity: integer("cyclomatic_complexity"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("code_blob_analysis_repo_blob_parser_uidx").on(
      table.repoId,
      table.blobSha,
      table.parserVersion,
    ),
    index("code_blob_analysis_org_repo_idx").on(table.orgId, table.repoId),
  ],
);

/** Per-file metrics for one snapshot. */
export const codeFileMetric = pgTable(
  "code_file_metric",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => codeSnapshot.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    directory: text("directory").notNull().default(""),
    language: text("language"),
    blobSha: text("blob_sha"),
    loc: integer("loc"),
    functionCount: integer("function_count"),
    cyclomaticComplexity: integer("cyclomatic_complexity"),
    commits30d: integer("commits_30d").notNull().default(0),
    commits90d: integer("commits_90d").notNull().default(0),
    commits365d: integer("commits_365d").notNull().default(0),
    authorCount: integer("author_count").notNull().default(0),
    topAuthorsJson: jsonb("top_authors_json").notNull(),
    fanIn: integer("fan_in").notNull().default(0),
    fanOut: integer("fan_out").notNull().default(0),
    instability: doublePrecision("instability"),
    cycleId: integer("cycle_id"),
    clusterId: integer("cluster_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("code_file_metric_snapshot_path_uidx").on(table.snapshotId, table.path),
    index("code_file_metric_org_repo_idx").on(table.orgId, table.repoId),
    index("code_file_metric_snapshot_dir_idx").on(table.snapshotId, table.directory),
    index("code_file_metric_snapshot_churn_idx").on(table.snapshotId, table.commits90d),
  ],
);

/** Resolved or external dependency edge for one snapshot. */
export const codeDependency = pgTable(
  "code_dependency",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => codeSnapshot.id, { onDelete: "cascade" }),
    sourcePath: text("source_path").notNull(),
    targetPath: text("target_path"),
    externalName: text("external_name"),
    /** import | require | reexport | dynamic */
    kind: text("kind").notNull().default("import"),
    line: integer("line"),
    typeOnly: integer("type_only").notNull().default(0),
    /** resolved | external | unresolved */
    resolution: text("resolution").notNull().default("unresolved"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("code_dependency_snapshot_source_idx").on(table.snapshotId, table.sourcePath),
    index("code_dependency_snapshot_target_idx").on(table.snapshotId, table.targetPath),
    index("code_dependency_org_repo_idx").on(table.orgId, table.repoId),
  ],
);

/** File-level change from git history (blobless-safe raw log). */
export const gitCommitFile = pgTable(
  "git_commit_file",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    commitSha: text("commit_sha").notNull(),
    path: text("path").notNull(),
    previousPath: text("previous_path"),
    /** A | M | D | R | C | T | U */
    changeType: text("change_type").notNull(),
    additions: integer("additions"),
    deletions: integer("deletions"),
    authoredAt: timestamp("authored_at", { withTimezone: true }),
    authorName: text("author_name"),
    authorEmail: text("author_email"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("git_commit_file_repo_commit_path_uidx").on(
      table.repoId,
      table.commitSha,
      table.path,
    ),
    index("git_commit_file_repo_path_authored_idx").on(table.repoId, table.path, table.authoredAt),
    index("git_commit_file_org_repo_idx").on(table.orgId, table.repoId),
  ],
);

/** Files that frequently change together. */
export const codeCoupling = pgTable(
  "code_coupling",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => codeSnapshot.id, { onDelete: "cascade" }),
    pathA: text("path_a").notNull(),
    pathB: text("path_b").notNull(),
    supportCount: integer("support_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("code_coupling_snapshot_pair_uidx").on(table.snapshotId, table.pathA, table.pathB),
    index("code_coupling_org_repo_idx").on(table.orgId, table.repoId),
  ],
);

/** Changed files on a pull request for a given head SHA. */
export const pullRequestFile = pgTable(
  "pull_request_file",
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
    headSha: text("head_sha").notNull(),
    path: text("path").notNull(),
    previousPath: text("previous_path"),
    /** added | modified | removed | renamed */
    status: text("status").notNull(),
    additions: integer("additions"),
    deletions: integer("deletions"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pull_request_file_pr_head_path_uidx").on(
      table.pullRequestId,
      table.headSha,
      table.path,
    ),
    index("pull_request_file_org_repo_idx").on(table.orgId, table.repoId),
  ],
);

/** Computed blast-radius / impact for a PR head SHA. */
export const pullRequestImpact = pgTable(
  "pull_request_impact",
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
    headSha: text("head_sha").notNull(),
    baseSha: text("base_sha"),
    snapshotId: text("snapshot_id").references(() => codeSnapshot.id, { onDelete: "set null" }),
    /** queued | running | ready | error */
    status: text("status").notNull().default("queued"),
    riskLevel: text("risk_level"),
    summaryJson: jsonb("summary_json"),
    affectedFilesJson: jsonb("affected_files_json"),
    newCyclesJson: jsonb("new_cycles_json"),
    affectedTestsJson: jsonb("affected_tests_json"),
    suggestedReviewersJson: jsonb("suggested_reviewers_json"),
    error: text("error"),
    computedAt: timestamp("computed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pull_request_impact_pr_head_uidx").on(table.pullRequestId, table.headSha),
    index("pull_request_impact_org_repo_idx").on(table.orgId, table.repoId),
    index("pull_request_impact_status_idx").on(table.orgId, table.status),
  ],
);
