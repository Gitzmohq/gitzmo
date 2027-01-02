import {
  buildModularityGraph,
  type ColorBy,
  colorForKey,
  filterModularityGraph,
  type ModularityEdge,
  type ModularityFileMetric,
  type SizeBy,
} from "@gitzmo/modularity";
import { useEffect, useMemo, useRef, useState } from "react";
import { readVizThemeColors, subscribeThemeChange, type VizThemeColors } from "#/lib/theme-colors";

export type ModularityGraphProps = {
  files: ModularityFileMetric[];
  edges: ModularityEdge[];
  colorBy: ColorBy;
  sizeBy: SizeBy;
  highlightCycles: boolean;
  search: string;
  selectedPath: string | null;
  onSelect: (path: string | null) => void;
  fitToken: number;
  resetToken: number;
};

const NODE_SIZE_MIN = 6;
const NODE_SIZE_MAX = 18;
const CYCLE_COLOR = "#be123c";

function nodeSize(value: number, max: number): number {
  const t = max <= 0 ? 0 : Math.min(1, Math.max(0, value / max));
  // Smooth sqrt scale keeps medium nodes readable without giant blobs.
  return NODE_SIZE_MIN + Math.sqrt(t) * (NODE_SIZE_MAX - NODE_SIZE_MIN);
}

function edgeColor(theme: VizThemeColors, inCycle: boolean): string {
  if (inCycle) return CYCLE_COLOR;
  // Prefer a slate that stays visible on both stage backgrounds.
  return theme.mode === "dark" ? "#94a3b8" : "#64748b";
}

function dimmedNodeColor(theme: VizThemeColors): string {
  return theme.mode === "dark" ? "#334155" : "#cbd5e1";
}

export function ModularityGraphCanvas(props: ModularityGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Sigma's event map is large; keep a loose handle after dynamic import.
  // biome-ignore lint/suspicious/noExplicitAny: client-only Sigma instance
  const sigmaRef = useRef<any>(null);
  // biome-ignore lint/suspicious/noExplicitAny: graphology Graph instance
  const graphRef = useRef<any>(null);
  const themeRef = useRef<VizThemeColors>(readVizThemeColors());
  const [themeVersion, setThemeVersion] = useState(0);
  const onSelectRef = useRef(props.onSelect);
  onSelectRef.current = props.onSelect;

  useEffect(() => {
    return subscribeThemeChange(() => {
      themeRef.current = readVizThemeColors(containerRef.current);
      setThemeVersion((value) => value + 1);
    });
  }, []);

  const model = useMemo(
    () =>
      buildModularityGraph({
        files: props.files,
        edges: props.edges,
        colorBy: props.colorBy,
        sizeBy: props.sizeBy,
      }),
    [props.files, props.edges, props.colorBy, props.sizeBy],
  );

  const filtered = useMemo(() => filterModularityGraph(model, props.search), [model, props.search]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === "undefined") return;
    let cancelled = false;

    void (async () => {
      const [{ default: Graph }, { default: forceAtlas2 }, { default: Sigma }] = await Promise.all([
        import("graphology"),
        import("graphology-layout-forceatlas2"),
        import("sigma"),
      ]);
      if (cancelled || !containerRef.current) return;

      const theme = readVizThemeColors(containerRef.current);
      themeRef.current = theme;

      const graph = new Graph({ type: "directed", multi: false });
      const maxSize = Math.max(...model.nodes.map((node) => node.sizeValue), 1);
      const count = Math.max(model.nodes.length, 1);

      for (let i = 0; i < model.nodes.length; i += 1) {
        const node = model.nodes[i];
        if (!node) continue;
        const angle = (i / count) * Math.PI * 2;
        const radius = 72 + (i % 4) * 10;
        graph.addNode(node.path, {
          label: node.path.split("/").pop() ?? node.path,
          x: Math.cos(angle) * radius + (Math.random() - 0.5) * 6,
          y: Math.sin(angle) * radius + (Math.random() - 0.5) * 6,
          size: nodeSize(node.sizeValue, maxSize),
          color: colorForKey(node.colorKey),
          community: node.community,
          inCycle: node.inCycle,
          path: node.path,
        });
      }

      for (const edge of model.edges) {
        if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target)) continue;
        if (graph.hasDirectedEdge(edge.source, edge.target)) continue;
        graph.addDirectedEdge(edge.source, edge.target, {
          size: edge.inCycle ? 1.6 : 0.75,
          color: edgeColor(theme, edge.inCycle),
          inCycle: edge.inCycle,
        });
      }

      forceAtlas2.assign(graph, {
        iterations: 260,
        settings: {
          gravity: 0.12,
          scalingRatio: 180,
          strongGravityMode: false,
          slowDown: 5,
          barnesHutOptimize: false,
          outboundAttractionDistribution: true,
          adjustSizes: true,
        },
      });

      // Extra spatial breathing room between clustered communities.
      graph.forEachNode((nodeId: string, attrs: { x?: number; y?: number }) => {
        graph.setNodeAttribute(nodeId, "x", (attrs.x ?? 0) * 1.35);
        graph.setNodeAttribute(nodeId, "y", (attrs.y ?? 0) * 1.35);
      });

      const sigma = new Sigma(graph, containerRef.current, {
        settings: {
          allowInvalidContainer: true,
          renderLabels: true,
          labelDensity: 0.55,
          labelGridCellSize: 100,
          labelRenderedSizeThreshold: 4,
          stagePadding: 40,
          minEdgeThickness: 1.15,
        },
        // Keep DEFAULT_STYLES intact; override only theme-sensitive label chrome.
        nodeReducer: (_key, _data) => {
          const current = themeRef.current;
          return {
            labelColor: current.text,
            backdropColor: current.panelElevated,
            backdropShadowColor:
              current.mode === "dark" ? "rgba(0, 0, 0, 0.55)" : "rgba(0, 0, 0, 0.35)",
          };
        },
      });

      sigma.on("clickNode", ({ node }: { node: string }) => {
        onSelectRef.current(String(node));
      });
      sigma.on("clickStage", () => {
        onSelectRef.current(null);
      });

      // Fit with breathing room so clusters and edges stay readable.
      void sigma
        .getCamera()
        .reset({ duration: 0 })
        .then(() => {
          const state = sigma.getCamera().getState();
          sigma.getCamera().setState({ ...state, ratio: state.ratio * 1.25 });
        });

      sigmaRef.current = sigma;
      graphRef.current = graph;
    })();

    return () => {
      cancelled = true;
      sigmaRef.current?.kill();
      sigmaRef.current = null;
      graphRef.current = null;
    };
  }, [model]);

  // themeVersion retriggers label/edge colors on live theme switches.
  // biome-ignore lint/correctness/useExhaustiveDependencies: themeVersion is an imperative theme tick
  useEffect(() => {
    const sigma = sigmaRef.current;
    const graph = graphRef.current;
    if (!sigma || !graph) return;
    const theme = themeRef.current;

    graph.forEachNode((node: string, attrs: { inCycle?: boolean }) => {
      const visible = filtered.visiblePaths.has(node);
      const selected = props.selectedPath === node;
      const inCycle = Boolean(attrs.inCycle);
      const dimmed = !visible;
      let color = colorForKey(
        model.nodes.find((item) => item.path === node)?.colorKey ?? "community:0",
      );
      if (props.highlightCycles && inCycle) color = CYCLE_COLOR;
      // Teal selection stays readable against both light and dark stage backgrounds.
      if (selected) color = "#0f766e";
      graph.setNodeAttribute(node, "color", dimmed ? dimmedNodeColor(theme) : color);
      graph.setNodeAttribute(node, "hidden", dimmed);
      const base = nodeSize(
        model.nodes.find((item) => item.path === node)?.sizeValue ?? 1,
        Math.max(...model.nodes.map((item) => item.sizeValue), 1),
      );
      graph.setNodeAttribute(node, "size", selected ? Math.min(NODE_SIZE_MAX, base + 2) : base);
    });

    graph.forEachEdge(
      (edge: string, attrs: { inCycle?: boolean }, source: string, target: string) => {
        const visible = filtered.visiblePaths.has(source) && filtered.visiblePaths.has(target);
        const hot = props.highlightCycles && Boolean(attrs.inCycle);
        graph.setEdgeAttribute(edge, "hidden", !visible);
        graph.setEdgeAttribute(edge, "color", hot ? CYCLE_COLOR : edgeColor(theme, false));
        graph.setEdgeAttribute(edge, "size", hot ? 1.8 : 0.9);
      },
    );

    if (filtered.focusPath && graph.hasNode(filtered.focusPath)) {
      const display = sigma.getNodeDisplayData(filtered.focusPath);
      if (display) {
        void sigma
          .getCamera()
          .animate({ x: display.x, y: display.y, ratio: 0.55 }, { duration: 280 });
      }
    }

    sigma.refresh();
  }, [filtered, model.nodes, props.highlightCycles, props.selectedPath, themeVersion]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: fitToken is an imperative trigger
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma) return;
    void sigma
      .getCamera()
      .reset({ duration: 280 })
      .then(() => {
        const state = sigma.getCamera().getState();
        sigma.getCamera().setState({ ...state, ratio: state.ratio * 1.25 });
      });
  }, [props.fitToken]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: resetToken is an imperative trigger
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma) return;
    void sigma
      .getCamera()
      .reset({ duration: 280 })
      .then(() => {
        const state = sigma.getCamera().getState();
        sigma.getCamera().setState({ ...state, ratio: state.ratio * 1.25 });
      });
  }, [props.resetToken]);

  return (
    <div ref={containerRef} className="gz-modularity-canvas" data-testid="modularity-canvas" />
  );
}
