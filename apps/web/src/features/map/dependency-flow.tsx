import { aggregateFolderGraph } from "@gitzmo/map";
import {
  Background,
  Controls,
  type Edge,
  MarkerType,
  MiniMap,
  type Node,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import { Maximize2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import "@xyflow/react/dist/style.css";
import { type MapNodeData, mapNodeTypes } from "./map-nodes";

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
  return `oklch(72% 0.11 ${hue})`;
}

function metricColor(value: number, max: number, mode: Exclude<ColorBy, "folder">): string {
  const t = max <= 0 ? 0 : Math.min(1, value / max);
  if (mode === "churn") return `oklch(${78 - t * 28}% 0.14 ${40 + t * 20})`;
  if (mode === "complexity") return `oklch(${78 - t * 30}% 0.13 ${250 - t * 40})`;
  return `oklch(${78 - t * 25}% 0.1 180)`;
}

function nodeLabel(path: string): string {
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return "/";
  if (parts.length === 1) return parts[0] ?? path;
  const last = parts[parts.length - 1] ?? path;
  // Common folder names (src, lib) need parent context for uniqueness.
  if (last === "src" || last === "lib" || last === "components" || last === "features") {
    return parts.slice(-2).join("/");
  }
  return last;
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
      "elk.spacing.nodeNode": "36",
      "elk.layered.spacing.nodeNodeBetweenLayers": "64",
      "elk.edgeRouting": "ORTHOGONAL",
    },
    children: nodes.map((node) => ({
      id: node.id,
      width: 200,
      height: 56,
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

function ColorLegend(props: { colorBy: ColorBy }) {
  if (props.colorBy === "folder") {
    return (
      <div className="gz-map-legend">
        <span className="gz-map-legend-title">Folder</span>
        <span className="muted">Accent by top-level path</span>
      </div>
    );
  }
  const labels =
    props.colorBy === "churn"
      ? ["Low churn", "High churn"]
      : props.colorBy === "complexity"
        ? ["Simple", "Complex"]
        : ["Few authors", "Many authors"];
  return (
    <div className="gz-map-legend">
      <span className="gz-map-legend-title">
        {props.colorBy === "churn"
          ? "Churn"
          : props.colorBy === "complexity"
            ? "Complexity"
            : "Ownership"}
      </span>
      <div className="gz-map-legend-scale" data-mode={props.colorBy} />
      <div className="gz-map-legend-labels">
        <span>{labels[0]}</span>
        <span>{labels[1]}</span>
      </div>
    </div>
  );
}

function FitButton() {
  const { fitView } = useReactFlow();
  return (
    <button
      type="button"
      className="gz-map-tool-btn"
      title="Fit to view"
      onClick={() => void fitView({ padding: 0.18, duration: 220 })}
    >
      <Maximize2 size={14} aria-hidden />
      Fit
    </button>
  );
}

function DependencyFlowInner(props: {
  files: MapFileMetric[];
  edges: MapEdge[];
  colorBy: ColorBy;
  search: string;
  onSelect: (path: string) => void;
  selectedPath: string | null;
}) {
  const [expandPaths, setExpandPaths] = useState<string[]>(() => {
    const roots = new Set<string>();
    const depth2 = new Set<string>();
    for (const file of props.files) {
      const parts = file.path.split("/").filter(Boolean);
      if (parts[0]) roots.add(parts[0]);
      if (parts.length >= 2) depth2.add(`${parts[0]}/${parts[1]}`);
    }
    // Expand one to two levels so the canvas shows connected modules, not a stub.
    return [...roots, ...depth2];
  });
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [colorMode, setColorMode] = useState<"light" | "dark">(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "light"
      ? "light"
      : "dark",
  );

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      setColorMode(root.dataset.theme === "light" ? "light" : "dark");
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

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
      let accent = folderHue(node.path.split("/")[0] ?? node.path);
      let metricLabel: string | undefined;
      if (props.colorBy === "churn") {
        accent = metricColor(metric?.commits90d ?? node.fanIn, maxChurn, "churn");
        metricLabel = `${metric?.commits90d ?? 0} commits`;
      } else if (props.colorBy === "complexity") {
        accent = metricColor(metric?.cyclomaticComplexity ?? 0, maxComplexity, "complexity");
        metricLabel = `cx ${metric?.cyclomaticComplexity ?? 0}`;
      } else if (props.colorBy === "ownership") {
        accent = metricColor(metric?.authorCount ?? 0, maxAuthors, "ownership");
        metricLabel = `${metric?.authorCount ?? 0} authors`;
      }

      const data: MapNodeData = {
        label: nodeLabel(node.path),
        path: node.path,
        kind: node.kind,
        accent,
        metricLabel,
        selected: props.selectedPath === node.path,
        fileCount: node.fileCount,
        loc: metric?.loc ?? node.loc,
      };

      return {
        id: node.id,
        type: "mapNode",
        data,
        position: { x: (index % 5) * 220, y: Math.floor(index / 5) * 100 },
      };
    });

    const rfEdges: Edge[] = filteredEdges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "smoothstep",
      animated: false,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 16,
        height: 16,
        color: "color-mix(in oklab, var(--ui-text) 45%, transparent)",
      },
      style: {
        stroke: "color-mix(in oklab, var(--ui-text) 38%, transparent)",
        strokeWidth: Math.min(3, 1 + Math.log2(1 + edge.weight)),
      },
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
        nodeTypes={mapNodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        colorMode={colorMode}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        onNodeClick={(_, node) => {
          const path = String((node.data as MapNodeData).path ?? "");
          props.onSelect(path);
          const kind = String((node.data as MapNodeData).kind ?? "");
          if (kind === "folder" && path && !expandPaths.includes(path)) {
            setExpandPaths((prev) => [...prev, path]);
          }
        }}
        minZoom={0.2}
        maxZoom={1.8}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={18} size={1} color="color-mix(in oklab, var(--ui-text) 8%, transparent)" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          className="gz-map-minimap"
          bgColor={colorMode === "dark" ? "#171a21" : "#f4f5f7"}
          nodeColor={(node) => String((node.data as MapNodeData | undefined)?.accent ?? "#94a3b8")}
          maskColor={colorMode === "dark" ? "rgba(8, 10, 14, 0.58)" : "rgba(240, 240, 240, 0.55)"}
          maskStrokeColor={
            colorMode === "dark" ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.2)"
          }
        />
        <Panel position="top-left" className="gz-map-overlay-tools">
          <FitButton />
        </Panel>
        <Panel position="bottom-left">
          <ColorLegend colorBy={props.colorBy} />
        </Panel>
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
