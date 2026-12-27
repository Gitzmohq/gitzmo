import type { PullImpactView } from "./blast-radius-panel";

export const previewPullImpact: NonNullable<PullImpactView> = {
  id: "impact_preview_1",
  status: "ready",
  riskLevel: "high",
  headSha: "f7e6d5c4b3a29180706050403020100ffeeddccb",
  baseSha: "a1b2c3d4e5f678901234567890abcdef12345678",
  summaryJson: {
    summary:
      "This change touches the indexer and map layout path, pulling 8 direct dependents and 11 transitive modules into the blast radius, including a new cycle between map and impact helpers.",
  },
  affectedFilesJson: {
    hop1: [
      "apps/web/src/features/map/map-page.tsx",
      "apps/web/src/features/map/dependency-flow.tsx",
      "apps/web/src/lib/code.functions.ts",
      "packages/map/src/folder-graph.ts",
      "packages/map/src/architecture.ts",
      "packages/code-index/src/indexer.ts",
      "packages/impact/src/blast-radius.ts",
      "packages/db/src/schema/code-index.ts",
    ],
    hop2: [
      "apps/web/src/routes/_app/$org/repos/$repoId/map.tsx",
      "apps/web/src/features/impact/blast-radius-panel.tsx",
      "packages/impact/src/summary.ts",
      "packages/code-index/src/parsers/typescript.ts",
      "apps/web/src/generated/features.ts",
      "packages/jobs/src/workers/code-index.ts",
      "apps/web/src/features/code-index/overview-widget.tsx",
      "packages/map/src/index.ts",
      "apps/web/src/styles.css",
      "packages/ai/src/types.ts",
      "apps/web/src/routes/_app/$org/repos/$repoId/pulls/$pullNumber.tsx",
    ],
  },
  newCyclesJson: [
    [
      "packages/map/src/folder-graph.ts",
      "packages/impact/src/blast-radius.ts",
      "packages/map/src/folder-graph.ts",
    ],
  ],
  affectedTestsJson: [
    "packages/map/src/folder-graph.test.ts",
    "packages/map/src/architecture.test.ts",
    "packages/impact/src/blast-radius.test.ts",
    "packages/code-index/src/indexer.test.ts",
  ],
  suggestedReviewersJson: [
    {
      login: "ada",
      reason: "Top author on indexer + map",
      score: 9.2,
    },
    {
      login: "salman",
      reason: "Owns blast-radius tests",
      score: 7.4,
    },
    {
      login: "lee",
      reason: "Recent commits on schema",
      score: 6.1,
    },
  ],
  error: null,
  computedAt: new Date("2026-03-20T16:05:00.000Z").toISOString(),
};
