import Graph from "graphology";
import louvain from "graphology-communities-louvain";
import type { DependencyEdge } from "../parse/resolve";

export type GraphEdgeInput = {
  source: string;
  target: string;
  typeOnly: boolean;
};

export type FanMetrics = {
  fanIn: number;
  fanOut: number;
  instability: number;
};

export function edgesToGraphInput(
  dependencyEdges: DependencyEdge[],
  includeTypeOnly: boolean,
): GraphEdgeInput[] {
  const out: GraphEdgeInput[] = [];
  for (const edge of dependencyEdges) {
    if (edge.resolution !== "resolved" || !edge.targetPath) continue;
    if (!includeTypeOnly && edge.typeOnly) continue;
    out.push({
      source: edge.sourcePath,
      target: edge.targetPath,
      typeOnly: edge.typeOnly,
    });
  }
  return out;
}

export function buildGraph(edges: GraphEdgeInput[], options: { includeTypeOnly: boolean }): Graph {
  const graph = new Graph({ multi: false, type: "directed" });
  for (const edge of edges) {
    if (!options.includeTypeOnly && edge.typeOnly) continue;
    if (!graph.hasNode(edge.source)) graph.addNode(edge.source);
    if (!graph.hasNode(edge.target)) graph.addNode(edge.target);
    if (!graph.hasDirectedEdge(edge.source, edge.target)) {
      graph.addDirectedEdge(edge.source, edge.target);
    }
  }
  return graph;
}

export function computeFanMetrics(graph: Graph): Map<string, FanMetrics> {
  const result = new Map<string, FanMetrics>();
  graph.forEachNode((node) => {
    const fanIn = graph.inDegree(node) ?? 0;
    const fanOut = graph.outDegree(node) ?? 0;
    const total = fanIn + fanOut;
    const instability = total === 0 ? 0 : fanOut / total;
    result.set(node, { fanIn, fanOut, instability });
  });
  return result;
}

/** Tarjan strongly connected components. Returns each cycle group as a list of nodes. */
export function findCyclesTarjan(graph: Graph): string[][] {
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
      if (component.length > 1) {
        sccs.push(component);
      }
    }
  };

  graph.forEachNode((node) => {
    if (!index.has(node)) strongConnect(node);
  });

  return sccs;
}

export function assignLouvainClusters(graph: Graph): Map<string, number> {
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
  return new Map(Object.entries(communities).map(([node, cluster]) => [node, Number(cluster)]));
}

export function buildCycleIdMap(cycleGroups: string[][]): Map<string, number> {
  const map = new Map<string, number>();
  cycleGroups.forEach((group, cycleId) => {
    for (const path of group) {
      map.set(path, cycleId);
    }
  });
  return map;
}
