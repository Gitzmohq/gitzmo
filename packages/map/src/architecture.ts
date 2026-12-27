import { escapeMermaidLabel, folderKeyAtDepth, sanitizeMermaidNodeId } from "./path-utils";

export type ArchitectureEdge = {
  sourcePath: string;
  targetPath: string;
};

export type BuildArchitectureMermaidInput = {
  edges: ArchitectureEdge[];
  maxNodes?: number;
};

const DEFAULT_MAX_NODES = 34;

function chooseAggregationDepth(filePaths: string[]): number {
  const roots = new Set<string>();
  for (const path of filePaths) {
    const key = folderKeyAtDepth(path, 1);
    if (key) roots.add(key);
  }
  if (roots.size >= 2) return 1;
  const depth2 = new Set<string>();
  for (const path of filePaths) {
    const key = folderKeyAtDepth(path, 2);
    if (key) depth2.add(key);
  }
  return depth2.size >= 2 ? 2 : 1;
}

function aggregateFolderEdges(
  edges: ArchitectureEdge[],
  depth: number,
): Map<string, Map<string, number>> {
  const adj = new Map<string, Map<string, number>>();
  const add = (from: string, to: string) => {
    if (!from || !to || from === to) return;
    let inner = adj.get(from);
    if (!inner) {
      inner = new Map();
      adj.set(from, inner);
    }
    inner.set(to, (inner.get(to) ?? 0) + 1);
  };
  for (const edge of edges) {
    const from = folderKeyAtDepth(edge.sourcePath, depth);
    const to = folderKeyAtDepth(edge.targetPath, depth);
    add(from, to);
  }
  return adj;
}

function nodeDegree(adj: Map<string, Map<string, number>>, node: string): number {
  let degree = 0;
  const out = adj.get(node);
  if (out) {
    for (const w of out.values()) degree += w;
  }
  for (const [from, targets] of adj) {
    if (from === node) continue;
    if (targets.has(node)) degree += targets.get(node) ?? 0;
  }
  return degree;
}

function capNodes(
  adj: Map<string, Map<string, number>>,
  maxNodes: number,
): Map<string, Map<string, number>> {
  const allNodes = new Set<string>();
  for (const [from, targets] of adj) {
    allNodes.add(from);
    for (const to of targets.keys()) allNodes.add(to);
  }
  if (allNodes.size <= maxNodes) return adj;

  const ranked = [...allNodes]
    .map((node) => ({ node, degree: nodeDegree(adj, node) }))
    .sort((a, b) => b.degree - a.degree || a.node.localeCompare(b.node));
  const keep = new Set(ranked.slice(0, maxNodes).map((r) => r.node));

  const capped = new Map<string, Map<string, number>>();
  for (const [from, targets] of adj) {
    if (!keep.has(from)) continue;
    for (const [to, weight] of targets) {
      if (!keep.has(to)) continue;
      let inner = capped.get(from);
      if (!inner) {
        inner = new Map();
        capped.set(from, inner);
      }
      inner.set(to, (inner.get(to) ?? 0) + weight);
    }
  }
  return capped;
}

/**
 * Build a deterministic Mermaid flowchart (TB) from file-level dependency edges,
 * aggregated to folder granularity.
 */
export function buildArchitectureMermaid(input: BuildArchitectureMermaidInput): string {
  const maxNodes = input.maxNodes ?? DEFAULT_MAX_NODES;
  const paths = new Set<string>();
  for (const edge of input.edges) {
    paths.add(edge.sourcePath);
    paths.add(edge.targetPath);
  }
  const depth = chooseAggregationDepth([...paths]);
  const adj = capNodes(aggregateFolderEdges(input.edges, depth), maxNodes);

  const nodeIds = new Set<string>();
  for (const [from, targets] of adj) {
    nodeIds.add(from);
    for (const to of targets.keys()) nodeIds.add(to);
  }

  const sortedNodes = [...nodeIds].sort((a, b) => a.localeCompare(b));
  const idByFolder = new Map<string, string>();
  for (const folder of sortedNodes) {
    idByFolder.set(folder, sanitizeMermaidNodeId(folder || "root"));
  }

  const lines: string[] = ["flowchart TB"];
  for (const folder of sortedNodes) {
    const id = idByFolder.get(folder)!;
    const label = folder || "(root)";
    lines.push(`  ${id}["${escapeMermaidLabel(label)}"]`);
  }

  const edgeKeys: Array<{ from: string; to: string; weight: number }> = [];
  for (const [from, targets] of adj) {
    for (const [to, weight] of targets) {
      edgeKeys.push({ from, to, weight });
    }
  }
  edgeKeys.sort(
    (a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || b.weight - a.weight,
  );

  for (const { from, to, weight } of edgeKeys) {
    const fromId = idByFolder.get(from)!;
    const toId = idByFolder.get(to)!;
    const edgeLabel = weight > 1 ? `|${weight}|` : "";
    lines.push(`  ${fromId} -->${edgeLabel} ${toId}`);
  }

  return lines.join("\n");
}
