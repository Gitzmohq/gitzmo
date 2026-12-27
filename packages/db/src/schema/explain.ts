import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization } from "./auth";
import { codeSnapshot } from "./code-index";
import { repo } from "./github";

/**
 * Cached BYOK plain-English explanation for a repo, folder, file, or architecture scope.
 * Deterministic cache key: org + repo + scope + content hash + model + prompt version.
 */
export const codeExplanation = pgTable(
  "code_explanation",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repoId: text("repo_id")
      .notNull()
      .references(() => repo.id, { onDelete: "cascade" }),
    snapshotId: text("snapshot_id").references(() => codeSnapshot.id, {
      onDelete: "set null",
    }),
    /** repo | folder | file | architecture */
    scopeType: text("scope_type").notNull(),
    scopePath: text("scope_path").notNull().default(""),
    contentHash: text("content_hash").notNull(),
    modelId: text("model_id").notNull(),
    promptVersion: text("prompt_version").notNull(),
    summary: text("summary"),
    /** { purpose, responsibilities, dataFlow, entryPoints, caveats } */
    detailsJson: jsonb("details_json"),
    mermaidDiagram: text("mermaid_diagram"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    /** pending | ready | failed */
    status: text("status").notNull().default("pending"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("code_explanation_cache_uidx").on(
      table.orgId,
      table.repoId,
      table.scopeType,
      table.scopePath,
      table.contentHash,
      table.modelId,
      table.promptVersion,
    ),
    index("code_explanation_org_repo_status_idx").on(
      table.orgId,
      table.repoId,
      table.status,
    ),
    index("code_explanation_org_created_idx").on(table.orgId, table.createdAt),
  ],
);
