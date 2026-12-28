import type { Database } from "@gitzmo/db";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  detectBugs,
  getBlastRadius,
  getBug,
  getCodeHotspots,
  getFileDependencies,
  getRepoArchitecture,
  getReviewAnalytics,
  listBugs,
  listRepos,
  reportBug,
  updateBugStatusTool,
} from "./tools";

export type CreateMcpServerOptions = {
  db: Database;
  orgId: string;
};

export function createGitzmoMcpServer(options: CreateMcpServerOptions): McpServer {
  const ctx = { db: options.db, orgId: options.orgId };
  const server = new McpServer({
    name: "gitzmo",
    version: "0.1.0",
  });

  server.tool(
    "list_repos",
    "List connected repositories in the organization with latest index snapshot status.",
    {},
    async () => listRepos(ctx),
  );

  server.tool(
    "get_repo_architecture",
    "Folder and module architecture summary, top files, Mermaid diagram, and cached AI explanation when available.",
    { repoId: z.string().min(1) },
    async (args) => getRepoArchitecture(ctx, args),
  );

  server.tool(
    "get_file_dependencies",
    "Incoming and outgoing imports, co-change coupling, and file metrics for a path.",
    {
      repoId: z.string().min(1),
      path: z.string().min(1),
    },
    async (args) => getFileDependencies(ctx, args),
  );

  server.tool(
    "get_blast_radius",
    "Direct and 2-hop reverse dependents, affected tests, and cycle impact for a PR number or file path list.",
    {
      repoId: z.string().min(1),
      pullNumber: z.number().int().positive().optional(),
      paths: z.array(z.string()).optional(),
    },
    async (args) => getBlastRadius(ctx, args),
  );

  server.tool(
    "get_code_hotspots",
    "Top files ranked by complexity, churn, LOC, fan-in, or knowledge-silo risk.",
    {
      repoId: z.string().min(1),
      rankBy: z.enum(["complexity", "churn", "loc", "fan_in", "knowledge_silo"]).optional(),
      limit: z.number().int().positive().max(100).optional(),
    },
    async (args) => getCodeHotspots(ctx, args),
  );

  server.tool(
    "get_review_analytics",
    "Org or repo PR review bottlenecks, median/p90 time-to-first-review and time-to-merge, CI pass rate, and contributor workload.",
    {
      repoId: z.string().optional(),
      days: z.number().int().positive().max(365).optional(),
    },
    async (args) => getReviewAnalytics(ctx, args),
  );

  server.tool(
    "detect_bugs",
    "Enqueue an evidence-gated bug detection scan for a repository (PR diff, paths, or indexed snapshot).",
    {
      repoId: z.string().min(1),
      scope: z.enum(["pr", "paths", "snapshot"]).optional(),
      pullNumber: z.number().int().positive().optional(),
      paths: z.array(z.string().min(1)).max(40).optional(),
      commitSha: z.string().min(7).optional(),
    },
    async (args) => detectBugs(ctx, args),
  );

  server.tool(
    "list_bugs",
    "List bug findings filtered by repo, language, severity, category, status, or verifier.",
    {
      repoId: z.string().optional(),
      language: z.string().optional(),
      severity: z.string().optional(),
      category: z.string().optional(),
      status: z.string().optional(),
      verifier: z.string().optional(),
      limit: z.number().int().positive().max(500).optional(),
    },
    async (args) => listBugs(ctx, args),
  );

  server.tool(
    "get_bug",
    "Fetch a single bug finding by id or slug.",
    {
      id: z.string().optional(),
      slug: z.string().optional(),
      repoId: z.string().optional(),
    },
    async (args) => getBug(ctx, args),
  );

  server.tool(
    "report_bug",
    "Submit a verified bug finding from an external verifier (tla-ts, ruff, oxlint, semgrep, golangci-lint, kani).",
    {
      repoId: z.string().min(1),
      finding: z.record(z.string(), z.unknown()),
    },
    async (args) => reportBug(ctx, args),
  );

  server.tool(
    "update_bug_status",
    "Update bug triage status: open, confirmed, fixed, false_positive, or withdrawn.",
    {
      id: z.string().min(1),
      status: z.enum(["open", "confirmed", "fixed", "false_positive", "withdrawn"]),
    },
    async (args) => updateBugStatusTool(ctx, args),
  );

  return server;
}
