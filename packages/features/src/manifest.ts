/**
 * Declarative catalog of optional Gitzmo features.
 * Modules (code-index, map, impact, modularity, city, explain, bug-detection, mcp) plug in here.
 */

export type FeatureId =
  | "analytics"
  | "timeline"
  | "code-index"
  | "map"
  | "impact"
  | "modularity"
  | "city"
  | "explain"
  | "bug-detection"
  | "mcp";

export type FeaturePackageName =
  | "@gitzmo/analytics"
  | "@gitzmo/timeline"
  | "@gitzmo/code-index"
  | "@gitzmo/map"
  | "@gitzmo/impact"
  | "@gitzmo/modularity"
  | "@gitzmo/city"
  | "@gitzmo/explain"
  | "@gitzmo/bug-detection"
  | "@gitzmo/mcp";

export type FeatureDefinition = {
  id: FeatureId;
  label: string;
  description: string;
  /** Features that must also be enabled when this one is selected. */
  dependsOn: FeatureId[];
  /** npm workspace package that owns this feature (if any). */
  packageName?: FeaturePackageName;
  /** Worker job names registered when enabled. */
  jobs: string[];
  /** Web nav entries contributed when enabled. */
  nav: Array<{
    id: string;
    label: string;
    /** Path suffix under `/$org`, e.g. `/analytics`. */
    pathSuffix: string;
    group: "insights" | "home" | "settings";
  }>;
  /** Repo detail tabs contributed when enabled. */
  repoTabs: Array<{
    id: string;
    label: string;
    /** Path suffix under `/$org/repos/$repoId`, e.g. `/analytics`. */
    pathSuffix: string;
  }>;
  /**
   * Org Overview cards contributed when enabled.
   * Codegen wires these into the web registry so disabled features omit
   * widget and chart modules from the client bundle.
   */
  overviewWidgets: Array<{
    id: string;
    label: string;
    /** Client widget module specifier resolved from `apps/web`. */
    moduleSpecifier: string;
    /** Named export that is the React widget component. */
    exportName: string;
    /** Server-only data loader module (must end with `.server`). */
    dataModuleSpecifier: string;
    /** Named export that loads widget data (async server helper). */
    dataLoaderExportName: string;
  }>;
  /** Whether this feature ships Phase 1 installable code. */
  available: boolean;
};

export const FEATURE_MANIFEST: readonly FeatureDefinition[] = [
  {
    id: "analytics",
    label: "Workflow Analytics",
    description:
      "Review bottlenecks, time-to-review metrics, heatmaps, and repository momentum charts.",
    dependsOn: [],
    packageName: "@gitzmo/analytics",
    jobs: ["analytics.backfill", "analytics.rollup"],
    nav: [
      {
        id: "analytics",
        label: "Analytics",
        pathSuffix: "/analytics",
        group: "insights",
      },
    ],
    repoTabs: [
      {
        id: "analytics",
        label: "Analytics",
        pathSuffix: "/analytics",
      },
    ],
    overviewWidgets: [
      {
        id: "analytics-snapshot",
        label: "Analytics snapshot",
        moduleSpecifier: "#/features/analytics/overview-widget",
        exportName: "AnalyticsOverviewWidget",
        dataModuleSpecifier: "#/features/analytics/overview-widget.server",
        dataLoaderExportName: "loadAnalyticsOverviewData",
      },
    ],
    available: true,
  },
  {
    id: "timeline",
    label: "Merged PR Timeline",
    description:
      "Cross-repo merged PR explorer grouped by month, week, or day with Markdown and CSV export.",
    dependsOn: [],
    packageName: "@gitzmo/timeline",
    jobs: [],
    nav: [
      {
        id: "timeline",
        label: "Timeline",
        pathSuffix: "/timeline",
        group: "insights",
      },
    ],
    repoTabs: [],
    overviewWidgets: [
      {
        id: "recently-shipped",
        label: "Recently shipped",
        moduleSpecifier: "#/features/timeline/overview-widget",
        exportName: "TimelineOverviewWidget",
        dataModuleSpecifier: "#/features/timeline/overview-widget.server",
        dataLoaderExportName: "loadTimelineOverviewData",
      },
    ],
    available: true,
  },
  {
    id: "code-index",
    label: "Code Index",
    description: "Shared source indexer that feeds maps, impact, modularity, and city views.",
    dependsOn: [],
    packageName: "@gitzmo/code-index",
    jobs: ["code.index"],
    nav: [],
    repoTabs: [],
    overviewWidgets: [
      {
        id: "code-health-snapshot",
        label: "Code health snapshot",
        moduleSpecifier: "#/features/code-index/overview-widget",
        exportName: "CodeHealthOverviewWidget",
        dataModuleSpecifier: "#/features/code-index/overview-widget.server",
        dataLoaderExportName: "loadCodeHealthOverviewData",
      },
    ],
    available: true,
  },
  {
    id: "map",
    label: "Dependency Map",
    description: "Interactive dependency and architecture map for a repository.",
    dependsOn: ["code-index"],
    packageName: "@gitzmo/map",
    jobs: [],
    nav: [],
    repoTabs: [{ id: "map", label: "Map", pathSuffix: "/map" }],
    overviewWidgets: [],
    available: true,
  },
  {
    id: "impact",
    label: "PR Blast Radius",
    description: "Impact panel on pull requests showing reverse dependencies.",
    dependsOn: ["code-index"],
    packageName: "@gitzmo/impact",
    jobs: ["code.impact"],
    nav: [],
    repoTabs: [],
    overviewWidgets: [],
    available: true,
  },
  {
    id: "modularity",
    label: "Modularity Graph",
    description: "Clustered dependency graph for refactoring hotspots.",
    dependsOn: ["code-index"],
    packageName: "@gitzmo/modularity",
    jobs: [],
    nav: [],
    repoTabs: [{ id: "modularity", label: "Modularity", pathSuffix: "/modularity" }],
    overviewWidgets: [],
    available: true,
  },
  {
    id: "city",
    label: "Code City",
    description: "3D code city visualization with historical scrubbing.",
    dependsOn: ["code-index"],
    packageName: "@gitzmo/city",
    jobs: [],
    nav: [],
    repoTabs: [{ id: "city", label: "Code City", pathSuffix: "/city" }],
    overviewWidgets: [],
    available: true,
  },
  {
    id: "explain",
    label: "AI Explanations",
    description: "BYOK plain-English codebase explanations and PR impact review context.",
    dependsOn: ["code-index"],
    packageName: "@gitzmo/explain",
    jobs: ["code.explain"],
    nav: [],
    repoTabs: [],
    overviewWidgets: [],
    available: true,
  },
  {
    id: "bug-detection",
    label: "Bug Detection",
    description:
      "Graph-backed, evidence-gated bug findings with BYOK AI, external verifier ingest, and agent docs.",
    dependsOn: ["code-index"],
    packageName: "@gitzmo/bug-detection",
    jobs: ["code.bugscan"],
    nav: [],
    repoTabs: [{ id: "bugs", label: "Bugs", pathSuffix: "/bugs" }],
    overviewWidgets: [
      {
        id: "bugs-snapshot",
        label: "Bugs",
        moduleSpecifier: "#/features/bug-detection/overview-widget",
        exportName: "BugsOverviewWidget",
        dataModuleSpecifier: "#/features/bug-detection/overview-widget.server",
        dataLoaderExportName: "loadBugsOverviewData",
      },
    ],
    available: true,
  },
  {
    id: "mcp",
    label: "MCP Server",
    description: "Authenticated Streamable HTTP MCP tools and org-scoped API key management.",
    dependsOn: [],
    packageName: "@gitzmo/mcp",
    jobs: [],
    nav: [],
    repoTabs: [],
    overviewWidgets: [],
    available: true,
  },
] as const;

export const FEATURE_IDS = FEATURE_MANIFEST.map((feature) => feature.id);

export function getFeature(id: FeatureId): FeatureDefinition {
  const feature = FEATURE_MANIFEST.find((item) => item.id === id);
  if (!feature) {
    throw new Error(`Unknown feature: ${id}`);
  }
  return feature;
}

export function availableFeatures(): FeatureDefinition[] {
  return FEATURE_MANIFEST.filter((feature) => feature.available);
}
