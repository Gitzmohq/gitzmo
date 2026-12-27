import Graph from "graphology";
import louvain from "graphology-communities-louvain";
import type {
  ColorBy,
  ModularityEdge,
  ModularityFileMetric,
  ModularityGraphModel,
  ModularityNode,
  SizeBy,
} from "./types";

function numeric(value: number | null | undefined, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function sizeMetric(file: ModularityFileMetric, sizeBy: SizeBy): number {
  if (sizeBy === "fanIn") return Math.max(1, file.fanIn);
  if (sizeBy === "complexity") return Math.max(1, numeric(file.cyclomaticComplexity, 1));
  return Math.max(1, numeric(file.loc, 1));
}

export function colorKey(file: ModularityFileMetric, colorBy: ColorBy, community: number): string {
  if (colorBy === "community") return `community:${community}`;
  if (colorBy === "language") return `language:${file.language ?? "unknown"}`;
  if (colorBy === "churn") {
    const churn = file.commits90d;
    if (churn >= 20) return "churn:high";
    if (churn >= 8) return "churn:mid";
    return "churn:low";
  }
  const complexity = numeric(file.cyclomaticComplexity);
  if (complexity >= 15) return "complexity:high";
  if (complexity >= 8) return "complexity:mid";
  return "complexity:low";
}

function buildDirectedGraph(edges: ModularityEdge[], files: ModularityFileMetric[]): Graph {
  const graph = new Graph({ multi: false, type: "directed" });
  for (const file of files) {
    if (!graph.hasNode(file.path)) graph.addNode(file.path);
  }
  for (const edge of edges) {
    if (!graph.hasNode(edge.sourcePath) || !graph.hasNode(edge.targetPath)) continue;
    if (!graph.hasDirectedEdge(edge.sourcePath, edge.targetPath)) {
      graph.addDirectedEdge(edge.sourcePath, edge.targetPath);
    }
  }
  return graph;
}

function findCyclesTarjan(graph: Graph): string[][] {
  const index = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  let idx = 0;
  const sccs: string[][] = [];

  const strongConnect = (v: string) => {
    index.set(v, idx);
    lowlink.set(v, idx);
    idx += 1;
    stack.push(v);
    onStack.add(v);

    graph.forEachOutNeighbor(v, (w) => {
      if (!index.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v) ?? 0, lowlink.get(w) ?? 0));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v) ?? 0, index.get(w) ?? 0));
      }
    });

    if (lowlink.get(v) === index.get(v)) {
      const component: string[] = [];
      let w: string | undefined;
      do {
        w = stack.pop();
        if (w) {
          onStack.delete(w);
          component.push(w);
        }
      } while (w && w !== v);
      if (component.length > 1) sccs.push(component);
    }
  };

  graph.forEachNode((node) => {
    if (!index.has(node)) strongConnect(node);
  });
  return sccs;
}

function assignLouvainClusters(graph: Graph): Map<string, number> {
  const undirected = new Graph({ multi: false, type: "undirected" });
  graph.forEachNode((node) => {
    if (!undirected.hasNode(node)) undirected.addNode(node);
  });
  graph.forEachEdge((_edge, _attrs, source, target) => {
    if (!undirected.hasNode(source)) undirected.addNode(source);
    if (!undirected.hasNode(target)) undirected.addNode(target);
    if (!undirected.hasUndirectedEdge(source, target)) {
      undirected.addUndirectedEdge(source, target);
    }
  });
  const communities = louvain(undirected);
  const result = new Map<string, number>();
  for (const [node, community] of Object.entries(communities)) {
    result.set(node, Number(community));
  }
  return result;
}

export function buildModularityGraph(options: {
  files: ModularityFileMetric[];
  edges: ModularityEdge[];
  colorBy?: ColorBy;
  sizeBy?: SizeBy;
}): ModularityGraphModel {
  const colorBy = options.colorBy ?? "community";
  const sizeBy = options.sizeBy ?? "loc";
  const filesByPath = new Map(options.files.map((file) => [file.path, file]));
  const graph = buildDirectedGraph(
    options.edges.filter(
      (edge) => filesByPath.has(edge.sourcePath) && filesByPath.has(edge.targetPath),
    ),
    options.files,
  );

  const cycles = findCyclesTarjan(graph);
  const cycleNodes = new Set<string>();
  const cycleEdgeKeys = new Set<string>();
  for (const cycle of cycles) {
    for (const node of cycle) cycleNodes.add(node);
    for (let i = 0; i < cycle.length; i += 1) {
      const source = cycle[i];
      const target = cycle[(i + 1) % cycle.length];
      if (!source || !target) continue;
      cycleEdgeKeys.add(`${source}->${target}`);
      cycleEdgeKeys.add(`${target}->${source}`);
    }
  }

  const louvainMap = assignLouvainClusters(graph);
  const communities = new Set<number>();

  const nodes: ModularityNode[] = options.files.map((file) => {
    const community = file.clusterId ?? louvainMap.get(file.path) ?? 0;
    communities.add(community);
    return {
      path: file.path,
      directory: file.directory,
      language: file.language,
      loc: numeric(file.loc),
      complexity: numeric(file.cyclomaticComplexity),
      churn: file.commits90d,
      fanIn: file.fanIn,
      fanOut: file.fanOut,
      community,
      inCycle: cycleNodes.has(file.path) || file.cycleId != null,
      cycleId: file.cycleId,
      sizeValue: sizeMetric(file, sizeBy),
      colorKey: colorKey(file, colorBy, community),
    };
  });

  const edges = options.edges
    .filter((edge) => filesByPath.has(edge.sourcePath) && filesByPath.has(edge.targetPath))
    .map((edge) => ({
      source: edge.sourcePath,
      target: edge.targetPath,
      inCycle:
        cycleEdgeKeys.has(`${edge.sourcePath}->${edge.targetPath}`) ||
        (cycleNodes.has(edge.sourcePath) && cycleNodes.has(edge.targetPath)),
    }));

  return {
    nodes,
    edges,
    communities: [...communities].sort((a, b) => a - b),
    cycleNodeCount: nodes.filter((node) => node.inCycle).length,
  };
}

export function filterModularityGraph(
  model: ModularityGraphModel,
  query: string,
): { visiblePaths: Set<string>; focusPath: string | null } {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return { visiblePaths: new Set(model.nodes.map((node) => node.path)), focusPath: null };
  }

  const matches = model.nodes.filter(
    (node) =>
      node.path.toLowerCase().includes(trimmed) ||
      node.directory.toLowerCase().includes(trimmed) ||
      (node.language ?? "").toLowerCase().includes(trimmed),
  );
  const visible = new Set<string>();
  for (const match of matches) {
    visible.add(match.path);
    for (const edge of model.edges) {
      if (edge.source === match.path) visible.add(edge.target);
      if (edge.target === match.path) visible.add(edge.source);
    }
  }
  return {
    visiblePaths: visible,
    focusPath: matches[0]?.path ?? null,
  };
}

/** Palette keyed by community index for Gitzmo's teal-forward theme. */
export const COMMUNITY_COLORS = [
  "#0d9488",
  "#0369a1",
  "#7c3aed",
  "#c2410c",
  "#15803d",
  "#b45309",
  "#be123c",
  "#4338ca",
  "#0f766e",
  "#a16207",
] as const;

export function colorForKey(key: string): string {
  if (key.startsWith("community:")) {
    const id = Number(key.slice("community:".length)) || 0;
    return COMMUNITY_COLORS[Math.abs(id) % COMMUNITY_COLORS.length] ?? "#0d9488";
  }
  if (key === "churn:high") return "#c2410c";
  if (key === "churn:mid") return "#d97706";
  if (key === "churn:low") return "#0d9488";
  if (key === "complexity:high") return "#7c3aed";
  if (key === "complexity:mid") return "#6366f1";
  if (key === "complexity:low") return "#38bdf8";
  if (key.startsWith("language:")) {
    const language = key.slice("language:".length).toLowerCase();
    if (language.includes("typescript") || language === "ts") return "#3178c6";
    if (language.includes("javascript") || language === "js") return "#ca8a04";
    if (language.includes("python")) return "#15803d";
    if (language.includes("go")) return "#0ea5e9";
    if (language.includes("rust")) return "#c2410c";
    return "#64748b";
  }
  return "#0d9488";
}
