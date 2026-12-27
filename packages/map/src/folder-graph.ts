import { sanitizeMermaidNodeId } from "./path-utils";

export type FolderGraphFile = {
  path: string;
  fanIn?: number;
  fanOut?: number;
  loc?: number | null;
  language?: string | null;
};

export type FolderGraphEdge = {
  sourcePath: string;
  targetPath: string;
};

export type FolderGraphNode = {
  id: string;
  path: string;
  kind: "folder" | "file";
  fileCount: number;
  fanIn: number;
  fanOut: number;
  loc: number;
  expanded: boolean;
};

export type FolderGraphLink = {
  id: string;
  source: string;
  target: string;
  weight: number;
};

export type AggregateFolderGraphInput = {
  files: FolderGraphFile[];
  edges: FolderGraphEdge[];
  expandPaths?: string[];
};

function parentFolder(filePath: string): string {
  const idx = filePath.lastIndexOf("/");
  return idx <= 0 ? "" : filePath.slice(0, idx);
}

function isUnderExpanded(path: string, expandPaths: string[]): boolean {
  for (const root of expandPaths) {
    if (path === root) return true;
    if (root && (path.startsWith(`${root}/`) || filePathStartsWithDir(path, root))) return true;
  }
  return false;
}

function filePathStartsWithDir(filePath: string, dir: string): boolean {
  return filePath === dir || filePath.startsWith(`${dir}/`);
}

function bucketKey(filePath: string, expandPaths: string[]): string {
  const matching = expandPaths
    .filter((p) => isUnderExpanded(filePath, [p]))
    .sort((a, b) => b.length - a.length)[0];

  if (matching) {
    if (filePath === matching) return filePath;
    const remainder = filePath.startsWith(`${matching}/`)
      ? filePath.slice(matching.length + 1)
      : filePath;
    const child = remainder.split("/").filter(Boolean)[0];
    return child ? `${matching}/${child}` : matching;
  }

  const segments = filePath.split("/").filter(Boolean);
  if (segments.length <= 1) return segments[0] ?? "";
  if (expandPaths.length > 0) {
    return segments.slice(0, 2).join("/");
  }
  const top = segments[0];
  return top ?? "";
}

/**
 * Collapse file-level metrics and edges into folder-level nodes for the Map UI.
 * Expanded paths show one level deeper before rolling up again.
 */
export function aggregateFolderGraph(input: AggregateFolderGraphInput): {
  nodes: FolderGraphNode[];
  edges: FolderGraphLink[];
} {
  const expandPaths = input.expandPaths ?? [];
  const fileByPath = new Map(input.files.map((f) => [f.path, f]));

  const nodeStats = new Map<
    string,
    { fileCount: number; fanIn: number; fanOut: number; loc: number; kind: "folder" | "file" }
  >();

  const ensure = (key: string, kind: "folder" | "file") => {
    if (!nodeStats.has(key)) {
      nodeStats.set(key, { fileCount: 0, fanIn: 0, fanOut: 0, loc: 0, kind });
    }
    return nodeStats.get(key)!;
  };

  for (const file of input.files) {
    const key = bucketKey(file.path, expandPaths);
    const kind: "folder" | "file" = key === file.path ? "file" : "folder";
    const stats = ensure(key, kind);
    stats.fileCount += 1;
    stats.fanIn += file.fanIn ?? 0;
    stats.fanOut += file.fanOut ?? 0;
    stats.loc += file.loc ?? 0;
  }

  for (const path of fileByPath.keys()) {
    const key = bucketKey(path, expandPaths);
    if (!nodeStats.has(key)) ensure(key, key === path ? "file" : "folder");
  }

  const linkWeights = new Map<string, number>();
  const linkKey = (source: string, target: string) => `${source}\0${target}`;

  for (const edge of input.edges) {
    if (!edge.sourcePath || !edge.targetPath) continue;
    const source = bucketKey(edge.sourcePath, expandPaths);
    const target = bucketKey(edge.targetPath, expandPaths);
    if (!source || !target || source === target) continue;
    const k = linkKey(source, target);
    linkWeights.set(k, (linkWeights.get(k) ?? 0) + 1);
  }

  const nodes: FolderGraphNode[] = [...nodeStats.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, stats]) => ({
      id: sanitizeMermaidNodeId(path || "root"),
      path,
      kind: stats.kind,
      fileCount: stats.fileCount,
      fanIn: stats.fanIn,
      fanOut: stats.fanOut,
      loc: stats.loc,
      expanded: expandPaths.some((p) => p === path || path.startsWith(`${p}/`)),
    }));

  const edges: FolderGraphLink[] = [...linkWeights.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, weight]) => {
      const [source, target] = key.split("\0") as [string, string];
      return {
        id: `${sanitizeMermaidNodeId(source)}__${sanitizeMermaidNodeId(target)}`,
        source: sanitizeMermaidNodeId(source || "root"),
        target: sanitizeMermaidNodeId(target || "root"),
        weight,
      };
    });

  return { nodes, edges };
}

export { parentFolder };
