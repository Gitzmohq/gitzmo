import type { ExplanationView } from "#/lib/explain.functions";

export const previewArchitectureExplanation: ExplanationView = {
  id: "cex_preview_arch",
  scopeType: "architecture",
  scopePath: "",
  status: "ready",
  summary:
    "Acme Platform is a modular monorepo: web and API apps sit on shared packages for indexing, maps, and AI reviews.",
  details: {
    purpose:
      "Provide an internal developer platform for reviewing pull requests with architecture-aware context.",
    responsibilities: [
      "Index repository structure into snapshots and dependency edges.",
      "Render map, modularity, and city views from the same index.",
      "Run BYOK AI reviews that include blast-radius context when available.",
    ],
    dataFlow:
      "GitHub webhooks enqueue index and impact jobs. The worker writes code_snapshot metrics. Web loaders read those rows under org RLS and render visualizations. Explain jobs call the org BYOK model and cache results in code_explanation.",
    entryPoints: [
      "apps/web/src/routes/_app/$org/repos/$repoId/map.tsx",
      "apps/worker/src/index.ts",
      "packages/code-index/src/jobs.ts",
    ],
    caveats: [
      "Explanations are generated only on explicit user action.",
      "Large folders truncate source snippets and prefer high fan-in hubs.",
      "Secret-like strings are redacted before model calls.",
    ],
  },
  mermaidDiagram: `flowchart TB
  web["apps/web"] --> codeIndex["packages/code-index"]
  worker["apps/worker"] --> codeIndex
  codeIndex --> map["packages/map"]
  codeIndex --> explain["packages/explain"]
  explain --> ai["packages/ai"]`,
  modelId: "gpt-4.1-mini",
  promptVersion: "v1",
  inputTokens: 1840,
  outputTokens: 620,
  error: null,
  updatedAt: "2026-12-27T12:00:00.000Z",
};

export const previewFileExplanation: ExplanationView = {
  id: "cex_preview_file",
  scopeType: "file",
  scopePath: "apps/web/src/features/map/dependency-flow.tsx",
  status: "ready",
  summary:
    "DependencyFlow renders the interactive graph for the Repo Map, coloring nodes by folder, complexity, or ownership.",
  details: {
    purpose: "Visualize file-level dependency edges for a selected repository snapshot.",
    responsibilities: [
      "Layout nodes with a force-directed graph.",
      "Highlight the selected path and connected edges.",
      "Expose click selection back to the map page drawer.",
    ],
    dataFlow:
      "Map page passes files and edges from getRepoCodeMap. Clicks call onSelect, which updates the inspector drawer and optional Explain panel.",
    entryPoints: ["RepoMapPage", "DependencyFlow"],
    caveats: ["Large graphs are filtered by search and capped for readability."],
  },
  mermaidDiagram: null,
  modelId: "gpt-4.1-mini",
  promptVersion: "v1",
  inputTokens: 920,
  outputTokens: 310,
  error: null,
  updatedAt: "2026-12-27T12:05:00.000Z",
};

export const previewExplainTokenUsage = {
  used: 2460,
  limit: 200000,
};
