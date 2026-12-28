import { index, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { organization } from "./auth";
import { pullRequest, repo } from "./github";

/**
 * Verified or candidate bug finding for a repository (graph AI or external verifier).
 * Evidence-gated: trigger_trace, file_path + lines, rule_source, and confidence are required.
 */
export const bugDetection = pgTable(
  "bug_detection",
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
    commitSha: text("commit_sha"),
    branch: text("branch"),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    /** race_condition | null_deref | auth_rls | resource_leak | state_invariant | logic_error | security */
    category: text("category").notNull(),
    /** typescript | javascript | python | go | rust | sql | other */
    language: text("language").notNull(),
    /** critical | high | medium | low */
    severity: text("severity").notNull(),
    /** 0-100 confidence score after evidence gating. */
    confidence: integer("confidence").notNull(),
    filePath: text("file_path").notNull(),
    startLine: integer("start_line").notNull(),
    endLine: integer("end_line").notNull(),
    /** docs | tests | types | code_contract */
    ruleSource: text("rule_source").notNull(),
    /** Concrete step-by-step inputs, call sequence, or interleaving that triggers the bug. */
    triggerTrace: text("trigger_trace").notNull(),
    /** Minimal repro snippet or command. */
    reproduction: text("reproduction").notNull(),
    /** Minimal diff or fix guidance. */
    suggestedPatch: text("suggested_patch"),
    /** open | confirmed | fixed | false_positive | withdrawn */
    status: text("status").notNull().default("open"),
    /** gitzmo-graph-ai | tla-ts | semgrep | ruff | oxlint | golangci-lint | kani */
    verifier: text("verifier").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("bug_detection_org_repo_slug_uidx").on(table.orgId, table.repoId, table.slug),
    index("bug_detection_org_repo_status_idx").on(table.orgId, table.repoId, table.status),
    index("bug_detection_org_severity_idx").on(table.orgId, table.severity),
    index("bug_detection_org_language_idx").on(table.orgId, table.language),
    index("bug_detection_org_verifier_idx").on(table.orgId, table.verifier),
    index("bug_detection_org_created_idx").on(table.orgId, table.createdAt),
  ],
);
