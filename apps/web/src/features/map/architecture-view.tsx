import { useEffect, useRef, useState } from "react";

export function ArchitectureView(props: { mermaidSource: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      setError(null);
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "neutral",
          flowchart: { htmlLabels: false },
        });
        const id = `gz-arch-${Math.random().toString(36).slice(2, 10)}`;
        const { svg } = await mermaid.render(id, props.mermaidSource);
        if (cancelled || !containerRef.current) return;
        containerRef.current.innerHTML = svg;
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

  if (error) {
    return (
      <p className="status-warn" role="alert">
        {error}
      </p>
    );
  }

  return (
    <div
      ref={containerRef}
      className="gz-arch-canvas"
      role="img"
      aria-label="Architecture diagram"
    />
  );
}
