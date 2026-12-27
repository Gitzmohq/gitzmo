import type { CityFileMetric, CitySnapshotMeta } from "@gitzmo/city";

const file = (
  path: string,
  opts: Partial<CityFileMetric> & Pick<CityFileMetric, "loc" | "cyclomaticComplexity">,
): CityFileMetric => {
  const directory = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  return {
    path,
    directory,
    language: opts.language ?? "TypeScript",
    loc: opts.loc,
    cyclomaticComplexity: opts.cyclomaticComplexity,
    commits90d: opts.commits90d ?? 5,
    authorCount: opts.authorCount ?? 2,
    fanIn: opts.fanIn ?? 2,
    fanOut: opts.fanOut ?? 2,
    cycleId: opts.cycleId ?? null,
  };
};

export const previewCityFilesOlder: CityFileMetric[] = [
  file("apps/web/src/features/city/city-page.tsx", {
    loc: 180,
    cyclomaticComplexity: 10,
    commits90d: 8,
    fanIn: 1,
    fanOut: 4,
  }),
  file("apps/web/src/features/city/city-scene.tsx", {
    loc: 240,
    cyclomaticComplexity: 14,
    commits90d: 11,
    fanIn: 1,
    fanOut: 3,
  }),
  file("packages/city/src/treemap.ts", {
    loc: 140,
    cyclomaticComplexity: 9,
    commits90d: 6,
    fanIn: 2,
    fanOut: 2,
  }),
  file("packages/city/src/deltas.ts", {
    loc: 50,
    cyclomaticComplexity: 4,
    commits90d: 3,
    fanIn: 2,
    fanOut: 1,
  }),
  file("packages/code-index/src/index-repo.ts", {
    loc: 380,
    cyclomaticComplexity: 20,
    commits90d: 22,
    fanIn: 4,
    fanOut: 7,
  }),
  file("packages/code-index/src/graph/metrics.ts", {
    loc: 210,
    cyclomaticComplexity: 15,
    commits90d: 16,
    fanIn: 6,
    fanOut: 2,
    cycleId: 1,
  }),
  file("packages/map/src/folder-graph.ts", {
    loc: 130,
    cyclomaticComplexity: 8,
    commits90d: 7,
    fanIn: 3,
    fanOut: 2,
  }),
  file("packages/impact/src/blast-radius.ts", {
    loc: 190,
    cyclomaticComplexity: 11,
    commits90d: 9,
    fanIn: 2,
    fanOut: 3,
  }),
  file("packages/db/src/schema/code-index.ts", {
    loc: 250,
    cyclomaticComplexity: 2,
    commits90d: 8,
    fanIn: 8,
    fanOut: 0,
  }),
  file("packages/modularity/src/graph.ts", {
    loc: 150,
    cyclomaticComplexity: 10,
    commits90d: 5,
    fanIn: 3,
    fanOut: 2,
  }),
  file("packages/jobs/src/retention.ts", {
    loc: 120,
    cyclomaticComplexity: 7,
    commits90d: 2,
    fanIn: 1,
    fanOut: 2,
  }),
  file("apps/worker/src/index.ts", {
    loc: 200,
    cyclomaticComplexity: 11,
    commits90d: 10,
    fanIn: 1,
    fanOut: 5,
  }),
];

export const previewCityFiles: CityFileMetric[] = [
  file("apps/web/src/features/city/city-page.tsx", {
    loc: 240,
    cyclomaticComplexity: 12,
    commits90d: 14,
    fanIn: 2,
    fanOut: 5,
    authorCount: 3,
  }),
  file("apps/web/src/features/city/city-scene.tsx", {
    loc: 340,
    cyclomaticComplexity: 18,
    commits90d: 19,
    fanIn: 1,
    fanOut: 4,
    authorCount: 3,
  }),
  file("packages/city/src/treemap.ts", {
    loc: 190,
    cyclomaticComplexity: 12,
    commits90d: 10,
    fanIn: 3,
    fanOut: 3,
  }),
  file("packages/city/src/deltas.ts", {
    loc: 70,
    cyclomaticComplexity: 5,
    commits90d: 4,
    fanIn: 3,
    fanOut: 1,
  }),
  file("packages/code-index/src/index-repo.ts", {
    loc: 430,
    cyclomaticComplexity: 23,
    commits90d: 28,
    fanIn: 5,
    fanOut: 8,
    authorCount: 4,
  }),
  file("packages/code-index/src/graph/metrics.ts", {
    loc: 240,
    cyclomaticComplexity: 16,
    commits90d: 19,
    fanIn: 7,
    fanOut: 3,
    cycleId: 1,
    authorCount: 3,
  }),
  file("packages/map/src/folder-graph.ts", {
    loc: 150,
    cyclomaticComplexity: 10,
    commits90d: 8,
    fanIn: 4,
    fanOut: 2,
  }),
  file("packages/impact/src/blast-radius.ts", {
    loc: 220,
    cyclomaticComplexity: 13,
    commits90d: 12,
    fanIn: 3,
    fanOut: 4,
  }),
  file("packages/db/src/schema/code-index.ts", {
    loc: 280,
    cyclomaticComplexity: 2,
    commits90d: 9,
    fanIn: 9,
    fanOut: 0,
  }),
  file("packages/modularity/src/graph.ts", {
    loc: 180,
    cyclomaticComplexity: 11,
    commits90d: 9,
    fanIn: 4,
    fanOut: 2,
  }),
  file("packages/jobs/src/retention.ts", {
    loc: 170,
    cyclomaticComplexity: 9,
    commits90d: 5,
    fanIn: 2,
    fanOut: 3,
  }),
  file("apps/worker/src/index.ts", {
    loc: 230,
    cyclomaticComplexity: 12,
    commits90d: 14,
    fanIn: 1,
    fanOut: 6,
  }),
  file("packages/ui/src/panel.tsx", {
    loc: 90,
    cyclomaticComplexity: 4,
    commits90d: 3,
    fanIn: 12,
    fanOut: 0,
    language: "TypeScript",
  }),
  file("packages/features/src/manifest.ts", {
    loc: 220,
    cyclomaticComplexity: 3,
    commits90d: 6,
    fanIn: 5,
    fanOut: 1,
  }),
];

export const previewCitySnapshots: CitySnapshotMeta[] = [
  {
    id: "snap_city_0",
    commitSha: "1111111111111111111111111111111111111111",
    indexedAt: new Date("2026-01-15T12:00:00.000Z").toISOString(),
    fileCount: previewCityFilesOlder.length,
    dependencyCount: 18,
    cycleCount: 1,
    healthGrade: "C",
  },
  {
    id: "snap_city_1",
    commitSha: "2222222222222222222222222222222222222222",
    indexedAt: new Date("2026-02-12T12:00:00.000Z").toISOString(),
    fileCount: previewCityFilesOlder.length + 1,
    dependencyCount: 22,
    cycleCount: 1,
    healthGrade: "B",
  },
  {
    id: "snap_city_2",
    commitSha: "3333333333333333333333333333333333333333",
    indexedAt: new Date("2026-03-22T18:10:00.000Z").toISOString(),
    fileCount: previewCityFiles.length,
    dependencyCount: 28,
    cycleCount: 1,
    healthGrade: "B",
  },
];

export const previewCityFilesBySnapshot: Record<string, CityFileMetric[]> = {
  snap_city_0: previewCityFilesOlder,
  snap_city_1: previewCityFilesOlder.map((item) =>
    item.path.includes("city-scene")
      ? { ...item, loc: (item.loc ?? 0) + 40, commits90d: item.commits90d + 3 }
      : item,
  ),
  snap_city_2: previewCityFiles,
};
