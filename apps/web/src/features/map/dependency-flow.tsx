import { aggregateFolderGraph } from "@gitzmo/map";
import {
  Background,
  Controls,
  type Edge,
  MiniMap,
  type Node,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import { useEffect, useMemo, useState } from "react";
import "@xyflow/react/dist/style.css";

export type MapFileMetric = {
  path: string;
  directory: string;
  language: string | null;
  loc: number | null;
  cyclomaticComplexity: number | null;
  commits90d: number;
  authorCount: number;
  topAuthorsJson: Array<string | { login?: string; name?: string; commits?: number }>;
  fanIn: number;
  fanOut: number;
};

export type MapEdge = {
  sourcePath: string;
  targetPath: string;
  typeOnly?: boolean;
};

export type ColorBy = "folder" | "churn" | "complexity" | "ownership";

function folderHue(path: string): string {
  let hash = 0;
  for (let i = 0; i < path.length; i++) hash = (hash * 31 + path.charCodeAt(i)) >>> 0;
  const hue = hash % 360;
  return `oklch(72% 0.12 ${hue})`;
}

function metricColor(value: number, max: number, colorBy: ColorBy): string {
  if (colorBy === "folder") return folderHue(String(value));
  const t = max <= 0 ? 0 : Math.min(1, value / max);
  if (colorBy === "churn") return `oklch(${78 - t * 28}% 0.14 ${40 + t * 20})`;
  if (colorBy === "complexity") return `oklch(${78 - t * 30}% 0.13 ${250 - t * 40})`;
  return `oklch(${78 - t * 25}% 0.1 ${180})`;
}

async function layoutWithElk(
  nodes: Node[],
  edges: Edge[],
): Promise<{ nodes: Node[]; edges: Edge[] }> {
  const elkMod = await import("elkjs/lib/elk.bundled.js");
  const ELK = elkMod.default;
  const elk = new ELK();
  const graph = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.spacing.nodeNode": "28",
      "elk.layered.spacing.nodeNodeBetweenLayers": "48",
    },
    children: nodes.map((node) => ({
      id: node.id,
      width: 180,
      height: 44,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };
  const layouted = await elk.layout(graph);
  const positioned = nodes.map((node) => {
    const laid = layouted.children?.find((child: { id: string }) => child.id === node.id);
    return {
      ...node,
      position: {
        x: laid?.x ?? node.position.x,
        y: laid?.y ?? node.position.y,
      },
    };
  });
  return { nodes: positioned, edges };
}

function DependencyFlowInner(props: {
  files: MapFileMetric[];
  edges: MapEdge[];
  colorBy: ColorBy;
  search: string;
  onSelect: (path: string) => void;
  selectedPath: string | null;
}) {
  const [expandPaths, setExpandPaths] = useState<string[]>([]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const fileByPath = useMemo(() => {
    const map = new Map<string, MapFileMetric>();
    for (const file of props.files) map.set(file.path, file);
    return map;
  }, [props.files]);

  useEffect(() => {
    let cancelled = false;
    const aggregated = aggregateFolderGraph({
      files: props.files.map((file) => ({
        path: file.path,
        fanIn: file.fanIn,
        fanOut: file.fanOut,
        loc: file.loc,
        language: file.language,
      })),
      edges: props.edges,
      expandPaths,
    });

    const filteredNodes = aggregated.nodes.filter((node) => {
      if (!props.search.trim()) return true;
      return node.path.toLowerCase().includes(props.search.trim().toLowerCase());
    });
    const allowed = new Set(filteredNodes.map((node) => node.id));
    const filteredEdges = aggregated.edges.filter(
      (edge) => allowed.has(edge.source) && allowed.has(edge.target),
    );

    const maxChurn = Math.max(1, ...props.files.map((file) => file.commits90d));
    const maxComplexity = Math.max(1, ...props.files.map((file) => file.cyclomaticComplexity ?? 0));
    const maxAuthors = Math.max(1, ...props.files.map((file) => file.authorCount));

    const rfNodes: Node[] = filteredNodes.map((node, index) => {
      const metric = fileByPath.get(node.path);
      let color = folderHue(node.path.split("/")[0] ?? node.path);
      if (props.colorBy === "churn") {
        color = metricColor(metric?.commits90d ?? 0, maxChurn, "churn");
      } else if (props.colorBy === "complexity") {
        color = metricColor(metric?.cyclomaticComplexity ?? 0, maxComplexity, "complexity");
      } else if (props.colorBy === "ownership") {
        color = metricColor(metric?.authorCount ?? 0, maxAuthors, "ownership");
      }
      return {
        id: node.id,
        data: {
          label: node.path || "/",
          kind: node.kind,
          path: node.path,
        },
        position: { x: (index % 6) * 200, y: Math.floor(index / 6) * 80 },
        style: {
          background: color,
          border:
            props.selectedPath === node.path
              ? "2px solid var(--ui-text)"
              : "1px solid color-mix(in oklab, black 20%, transparent)",
          borderRadius: 8,
          fontSize: 12,
          padding: 8,
          width: 180,
        },
      };
    });

    const rfEdges: Edge[] = filteredEdges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      animated: false,
      style: { stroke: "color-mix(in oklab, var(--ui-text) 35%, transparent)" },
    }));

    void layoutWithElk(rfNodes, rfEdges).then((laid) => {
      if (cancelled) return;
      setNodes(laid.nodes);
      setEdges(laid.edges);
    });

    return () => {
      cancelled = true;
    };
  }, [
    props.files,
    props.edges,
    props.colorBy,
    props.search,
    props.selectedPath,
    expandPaths,
    fileByPath,
    setNodes,
    setEdges,
  ]);

  return (
    <div className="gz-map-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        fitView
        onNodeClick={(_, node) => {
          const path = String(node.data.path ?? "");
          props.onSelect(path);
          const kind = String(node.data.kind ?? "");
          if (kind === "folder" && path && !expandPaths.includes(path)) {
            setExpandPaths((prev) => [...prev, path]);
          }
        }}
        minZoom={0.2}
        maxZoom={1.8}
      >
        <Background gap={18} size={1} />
        <Controls />
        <MiniMap pannable zoomable />
      </ReactFlow>
    </div>
  );
}

export function DependencyFlow(props: {
  files: MapFileMetric[];
  edges: MapEdge[];
  colorBy: ColorBy;
  search: string;
  onSelect: (path: string) => void;
  selectedPath: string | null;
}) {
  return (
    <ReactFlowProvider>
      <DependencyFlowInner {...props} />
    </ReactFlowProvider>
  );
}
