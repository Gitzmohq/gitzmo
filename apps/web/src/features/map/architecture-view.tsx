import { Check, Copy, Download, Maximize2, Minus, Plus, RotateCcw } from "lucide-react";
import {
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

type ArchitectureViewProps = {
  mermaidSource: string;
  onNodeClick?: (label: string) => void;
};

function downloadSvg(svg: string, filename: string) {
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ArchitectureView(props: ArchitectureViewProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [copied, setCopied] = useState(false);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      setError(null);
      try {
        const mermaid = (await import("mermaid")).default;
        // Mermaid themeVariables only accept concrete colors (no CSS vars / color-mix).
        const dark = document.documentElement.dataset.theme === "dark";
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          themeVariables: {
            primaryColor: dark ? "#1f3a3a" : "#d9f3ef",
            primaryTextColor: dark ? "#f3f7f8" : "#14212b",
            primaryBorderColor: dark ? "#2f6f6a" : "#7bbbb3",
            lineColor: dark ? "#8aa0ab" : "#6b7c86",
            secondaryColor: dark ? "#243039" : "#eef5f4",
            tertiaryColor: dark ? "#1c262e" : "#f7fafb",
            background: "transparent",
            mainBkg: dark ? "#243039" : "#ffffff",
            nodeBorder: dark ? "#3a4a55" : "#d7e0e4",
            clusterBkg: dark ? "#1f2a32" : "#eef6f5",
            clusterBorder: dark ? "#3a4a55" : "#d7e0e4",
            titleColor: dark ? "#f3f7f8" : "#14212b",
            edgeLabelBackground: dark ? "#243039" : "#ffffff",
            fontFamily: "IBM Plex Sans, Segoe UI, sans-serif",
          },
          flowchart: {
            htmlLabels: true,
            curve: "basis",
            padding: 16,
            nodeSpacing: 36,
            rankSpacing: 48,
          },
        });
        const id = `gz-arch-${Math.random().toString(36).slice(2, 10)}`;
        const { svg } = await mermaid.render(id, props.mermaidSource);
        if (cancelled) return;
        setSvgMarkup(svg);
        setScale(1);
        setOffset({ x: 0, y: 0 });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to render architecture diagram");
        }
      }
    }
    void render();
    return () => {
      cancelled = true;
    };
  }, [props.mermaidSource]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !svgMarkup) return;
    stage.innerHTML = svgMarkup;
    const nodes = stage.querySelectorAll(".node, .cluster");
    for (const node of nodes) {
      const el = node as HTMLElement;
      el.style.cursor = "pointer";
      const onClick = () => {
        const label =
          el.querySelector(".nodeLabel, .cluster-label, foreignObject")?.textContent?.trim() ??
          el.id.replace(/^flowchart-/, "").replace(/-\d+$/, "");
        if (label) props.onNodeClick?.(label);
      };
      el.addEventListener("click", onClick);
      el.dataset.gzBound = "1";
    }
    return () => {
      for (const node of stage.querySelectorAll("[data-gz-bound]")) {
        node.replaceWith(node.cloneNode(true));
      }
    };
  }, [svgMarkup, props.onNodeClick]);

  const zoomBy = useCallback((delta: number) => {
    setScale((prev) => Math.min(2.4, Math.max(0.35, Number((prev + delta).toFixed(2)))));
  }, []);

  const fitView = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      ox: offset.x,
      oy: offset.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = event.clientX - dragRef.current.x;
    const dy = event.clientY - dragRef.current.y;
    setOffset({ x: dragRef.current.ox + dx, y: dragRef.current.oy + dy });
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!(event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    zoomBy(event.deltaY < 0 ? 0.08 : -0.08);
  };

  const copyMermaid = async () => {
    try {
      await navigator.clipboard.writeText(props.mermaidSource);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  if (error) {
    return (
      <p className="status-warn" role="alert">
        {error}
      </p>
    );
  }

  return (
    <div className="gz-arch-shell">
      <div className="gz-arch-toolbar" role="toolbar" aria-label="Architecture diagram controls">
        <div className="gz-arch-tool-group">
          <button
            type="button"
            className="gz-map-tool-btn"
            aria-label="Zoom out"
            onClick={() => zoomBy(-0.12)}
          >
            <Minus size={14} aria-hidden />
          </button>
          <span className="gz-arch-zoom-readout">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            className="gz-map-tool-btn"
            aria-label="Zoom in"
            onClick={() => zoomBy(0.12)}
          >
            <Plus size={14} aria-hidden />
          </button>
        </div>
        <div className="gz-arch-tool-group">
          <button type="button" className="gz-map-tool-btn" onClick={fitView} title="Fit diagram">
            <Maximize2 size={14} aria-hidden />
            Fit
          </button>
          <button
            type="button"
            className="gz-map-tool-btn"
            onClick={() => {
              setScale(1);
              setOffset({ x: 0, y: 0 });
            }}
            title="Reset view"
          >
            <RotateCcw size={14} aria-hidden />
            Reset
          </button>
        </div>
        <div className="gz-arch-tool-group">
          <button
            type="button"
            className="gz-map-tool-btn"
            onClick={() => void copyMermaid()}
            title="Copy Mermaid source"
          >
            {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
            {copied ? "Copied" : "Copy Mermaid"}
          </button>
          <button
            type="button"
            className="gz-map-tool-btn"
            disabled={!svgMarkup}
            onClick={() => downloadSvg(svgMarkup, "architecture.svg")}
            title="Download SVG"
          >
            <Download size={14} aria-hidden />
            SVG
          </button>
        </div>
      </div>

      <div
        ref={frameRef}
        className="gz-arch-canvas"
        role="img"
        aria-label="Architecture diagram"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        {!svgMarkup ? <p className="muted gz-arch-loading">Rendering diagram…</p> : null}
        <div
          ref={stageRef}
          className="gz-arch-stage"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          }}
        />
      </div>
    </div>
  );
}
