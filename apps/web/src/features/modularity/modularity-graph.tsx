import {
  buildModularityGraph,
  type ColorBy,
  colorForKey,
  filterModularityGraph,
  type ModularityEdge,
  type ModularityFileMetric,
  type SizeBy,
} from "@gitzmo/modularity";
import { useEffect, useMemo, useRef } from "react";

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

function nodeSize(value: number, max: number): number {
  const t = max <= 0 ? 0 : value / max;
  return 4 + Math.sqrt(t) * 14;
}

export function ModularityGraphCanvas(props: ModularityGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sigmaRef = useRef<{
    kill: () => void;
    refresh: () => void;
    getCamera: () => any;
    getNodeDisplayData: (id: string) => any;
    on: Function;
  } | null>(null);
  const graphRef = useRef<any>(null);
  const onSelectRef = useRef(props.onSelect);
  onSelectRef.current = props.onSelect;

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

      const graph = new Graph({ type: "directed", multi: false });
      const maxSize = Math.max(...model.nodes.map((node) => node.sizeValue), 1);

      for (const node of model.nodes) {
        graph.addNode(node.path, {
          label: node.path.split("/").pop() ?? node.path,
          x: Math.cos(model.nodes.indexOf(node)) * 12 + (Math.random() - 0.5),
          y: Math.sin(model.nodes.indexOf(node)) * 12 + (Math.random() - 0.5),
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
          size: edge.inCycle ? 2.2 : 1,
          color: edge.inCycle ? "#be123c" : "#94a3b8",
          inCycle: edge.inCycle,
        });
      }

      forceAtlas2.assign(graph, {
        iterations: 120,
        settings: {
          gravity: 1.1,
          scalingRatio: 18,
          strongGravityMode: true,
          slowDown: 2.5,
          barnesHutOptimize: true,
        },
      });

      const sigma = new Sigma(graph, containerRef.current, {
        settings: {
          allowInvalidContainer: true,
          renderLabels: true,
          labelDensity: 0.7,
          labelGridCellSize: 80,
          labelRenderedSizeThreshold: 6,
        },
      });

      sigma.on("clickNode", ({ node }: { node: string }) => {
        onSelectRef.current(String(node));
      });
      sigma.on("clickStage", () => {
        onSelectRef.current(null);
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

  useEffect(() => {
    const sigma = sigmaRef.current;
    const graph = graphRef.current;
    if (!sigma || !graph) return;

    graph.forEachNode((node: string, attrs: { inCycle?: boolean }) => {
      const visible = filtered.visiblePaths.has(node);
      const selected = props.selectedPath === node;
      const inCycle = Boolean(attrs.inCycle);
      const dimmed = !visible;
      let color = colorForKey(
        model.nodes.find((item) => item.path === node)?.colorKey ?? "community:0",
      );
      if (props.highlightCycles && inCycle) color = "#be123c";
      if (selected) color = "#0f766e";
      graph.setNodeAttribute(node, "color", dimmed ? "#cbd5e1" : color);
      graph.setNodeAttribute(node, "hidden", dimmed);
      graph.setNodeAttribute(
        node,
        "size",
        selected
          ? nodeSize(
              model.nodes.find((item) => item.path === node)?.sizeValue ?? 1,
              Math.max(...model.nodes.map((item) => item.sizeValue), 1),
            ) * 1.35
          : nodeSize(
              model.nodes.find((item) => item.path === node)?.sizeValue ?? 1,
              Math.max(...model.nodes.map((item) => item.sizeValue), 1),
            ),
      );
    });

    graph.forEachEdge(
      (edge: string, attrs: { inCycle?: boolean }, source: string, target: string) => {
        const visible = filtered.visiblePaths.has(source) && filtered.visiblePaths.has(target);
        const hot = props.highlightCycles && Boolean(attrs.inCycle);
        graph.setEdgeAttribute(edge, "hidden", !visible);
        graph.setEdgeAttribute(edge, "color", hot ? "#be123c" : "#94a3b8");
        graph.setEdgeAttribute(edge, "size", hot ? 2.4 : 1);
      },
    );

    if (filtered.focusPath && graph.hasNode(filtered.focusPath)) {
      const display = sigma.getNodeDisplayData(filtered.focusPath);
      if (display) {
        void sigma
          .getCamera()
          .animate({ x: display.x, y: display.y, ratio: 0.35 }, { duration: 280 });
      }
    }

    sigma.refresh();
  }, [filtered, model.nodes, props.highlightCycles, props.selectedPath]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: fitToken is an imperative trigger
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma) return;
    void sigma.getCamera().reset({ duration: 280 });
  }, [props.fitToken]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: resetToken is an imperative trigger
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma) return;
    void sigma.getCamera().animate({ x: 0.5, y: 0.5, ratio: 1 }, { duration: 280 });
  }, [props.resetToken]);

  return (
    <div ref={containerRef} className="gz-modularity-canvas" data-testid="modularity-canvas" />
  );
}
