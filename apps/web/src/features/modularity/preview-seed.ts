import type { ModularityEdge, ModularityFileMetric } from "@gitzmo/modularity";

export type ModularitySnapshot = {
  id: string;
  commitSha: string;
  status: string;
  healthGrade: string | null;
  healthScore: number | null;
  cycleCount: number;
  fileCount: number;
  dependencyCount: number;
  indexedAt: string | null;
};

const pkg = (
  path: string,
  opts: Partial<ModularityFileMetric> & Pick<ModularityFileMetric, "loc" | "cyclomaticComplexity">,
): ModularityFileMetric => {
  const directory = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  return {
    path,
    directory,
    language: opts.language ?? "TypeScript",
    loc: opts.loc,
    cyclomaticComplexity: opts.cyclomaticComplexity,
    commits90d: opts.commits90d ?? 6,
    authorCount: opts.authorCount ?? 2,
    fanIn: opts.fanIn ?? 2,
    fanOut: opts.fanOut ?? 3,
    cycleId: opts.cycleId ?? null,
    clusterId: opts.clusterId ?? null,
  };
};

export const previewModularityFiles: ModularityFileMetric[] = [
  pkg("apps/web/src/features/modularity/modularity-page.tsx", {
    loc: 260,
    cyclomaticComplexity: 14,
    commits90d: 16,
    fanIn: 2,
    fanOut: 5,
    clusterId: 0,
  }),
  pkg("apps/web/src/features/modularity/modularity-graph.tsx", {
    loc: 310,
    cyclomaticComplexity: 18,
    commits90d: 21,
    fanIn: 1,
    fanOut: 4,
    clusterId: 0,
  }),
  pkg("apps/web/src/lib/code.functions.ts", {
    loc: 220,
    cyclomaticComplexity: 9,
    commits90d: 12,
    fanIn: 6,
    fanOut: 7,
    clusterId: 0,
  }),
  pkg("packages/modularity/src/graph.ts", {
    loc: 180,
    cyclomaticComplexity: 11,
    commits90d: 9,
    fanIn: 4,
    fanOut: 2,
    clusterId: 1,
    cycleId: 1,
  }),
  pkg("packages/modularity/src/index.ts", {
    loc: 40,
    cyclomaticComplexity: 1,
    commits90d: 3,
    fanIn: 5,
    fanOut: 1,
    clusterId: 1,
  }),
  pkg("packages/code-index/src/graph/metrics.ts", {
    loc: 240,
    cyclomaticComplexity: 16,
    commits90d: 19,
    fanIn: 7,
    fanOut: 3,
    clusterId: 1,
    cycleId: 1,
  }),
  pkg("packages/code-index/src/index-repo.ts", {
    loc: 420,
    cyclomaticComplexity: 22,
    commits90d: 28,
    fanIn: 3,
    fanOut: 8,
    clusterId: 1,
  }),
  pkg("packages/map/src/folder-graph.ts", {
    loc: 150,
    cyclomaticComplexity: 10,
    commits90d: 8,
    fanIn: 4,
    fanOut: 2,
    clusterId: 2,
  }),
  pkg("packages/map/src/architecture.ts", {
    loc: 160,
    cyclomaticComplexity: 8,
    commits90d: 7,
    fanIn: 3,
    fanOut: 2,
    clusterId: 2,
  }),
  pkg("packages/impact/src/blast-radius.ts", {
    loc: 210,
    cyclomaticComplexity: 13,
    commits90d: 11,
    fanIn: 3,
    fanOut: 4,
    clusterId: 2,
  }),
  pkg("packages/city/src/treemap.ts", {
    loc: 190,
    cyclomaticComplexity: 12,
    commits90d: 10,
    fanIn: 2,
    fanOut: 3,
    clusterId: 3,
  }),
  pkg("packages/city/src/deltas.ts", {
    loc: 70,
    cyclomaticComplexity: 5,
    commits90d: 4,
    fanIn: 2,
    fanOut: 1,
    clusterId: 3,
  }),
  pkg("packages/db/src/schema/code-index.ts", {
    loc: 280,
    cyclomaticComplexity: 2,
    commits90d: 9,
    fanIn: 9,
    fanOut: 0,
    clusterId: 4,
    language: "TypeScript",
  }),
  pkg("packages/jobs/src/retention.ts", {
    loc: 170,
    cyclomaticComplexity: 9,
    commits90d: 5,
    fanIn: 2,
    fanOut: 3,
    clusterId: 4,
  }),
  pkg("apps/worker/src/index.ts", {
    loc: 230,
    cyclomaticComplexity: 12,
    commits90d: 14,
    fanIn: 1,
    fanOut: 6,
    clusterId: 4,
  }),
];

export const previewModularityEdges: ModularityEdge[] = [
  {
    sourcePath: "apps/web/src/features/modularity/modularity-page.tsx",
    targetPath: "apps/web/src/features/modularity/modularity-graph.tsx",
  },
  {
    sourcePath: "apps/web/src/features/modularity/modularity-graph.tsx",
    targetPath: "packages/modularity/src/graph.ts",
  },
  {
    sourcePath: "packages/modularity/src/index.ts",
    targetPath: "packages/modularity/src/graph.ts",
  },
  {
    sourcePath: "packages/modularity/src/graph.ts",
    targetPath: "packages/code-index/src/graph/metrics.ts",
  },
  {
    sourcePath: "packages/code-index/src/graph/metrics.ts",
    targetPath: "packages/modularity/src/graph.ts",
  },
  {
    sourcePath: "packages/code-index/src/index-repo.ts",
    targetPath: "packages/code-index/src/graph/metrics.ts",
  },
  {
    sourcePath: "packages/code-index/src/index-repo.ts",
    targetPath: "packages/db/src/schema/code-index.ts",
  },
  {
    sourcePath: "apps/web/src/lib/code.functions.ts",
    targetPath: "packages/map/src/architecture.ts",
  },
  {
    sourcePath: "apps/web/src/lib/code.functions.ts",
    targetPath: "packages/code-index/src/index-repo.ts",
  },
  {
    sourcePath: "packages/map/src/architecture.ts",
    targetPath: "packages/map/src/folder-graph.ts",
  },
  {
    sourcePath: "packages/impact/src/blast-radius.ts",
    targetPath: "packages/map/src/folder-graph.ts",
  },
  {
    sourcePath: "packages/city/src/treemap.ts",
    targetPath: "packages/city/src/deltas.ts",
  },
  {
    sourcePath: "apps/worker/src/index.ts",
    targetPath: "packages/jobs/src/retention.ts",
  },
  {
    sourcePath: "packages/jobs/src/retention.ts",
    targetPath: "packages/db/src/schema/code-index.ts",
  },
  {
    sourcePath: "apps/web/src/features/modularity/modularity-page.tsx",
    targetPath: "apps/web/src/lib/code.functions.ts",
  },
];

export const previewModularitySnapshot: ModularitySnapshot = {
  id: "snap_modularity_preview",
  commitSha: "f4e5d6c7b8a901234567890abcdef1234567890",
  status: "ready",
  healthGrade: "B",
  healthScore: 79,
  cycleCount: 1,
  fileCount: previewModularityFiles.length,
  dependencyCount: previewModularityEdges.length,
  indexedAt: new Date("2026-03-22T18:10:00.000Z").toISOString(),
};
