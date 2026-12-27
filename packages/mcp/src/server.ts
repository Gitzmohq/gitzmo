import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Database } from "@gitzmo/db";
import {
  getBlastRadius,
  getCodeHotspots,
  getFileDependencies,
  getRepoArchitecture,
  getReviewAnalytics,
  listRepos,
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
      rankBy: z
        .enum(["complexity", "churn", "loc", "fan_in", "knowledge_silo"])
        .optional(),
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

  return server;
}
