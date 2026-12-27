import { Check, Copy } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export function ExplainMermaidBlock(props: { source: string }) {
  const reactId = useId().replace(/:/g, "");
  const svgHostRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [svgMarkup, setSvgMarkup] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    async function render() {
      setError(null);
      try {
        const mermaid = (await import("mermaid")).default;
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
            fontFamily: "IBM Plex Sans, Segoe UI, sans-serif",
          },
          flowchart: {
            htmlLabels: true,
            curve: "basis",
            padding: 12,
            nodeSpacing: 28,
            rankSpacing: 36,
          },
        });
        const id = `gz-explain-mmd-${reactId}`;
        const { svg } = await mermaid.render(id, props.source);
        if (!cancelled) setSvgMarkup(svg);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not render diagram");
          setShowSource(true);
          setSvgMarkup("");
        }
      }
    }
    void render();
    return () => {
      cancelled = true;
    };
  }, [mounted, props.source, reactId]);

  useEffect(() => {
    const host = svgHostRef.current;
    if (!host) return;
    host.replaceChildren();
    if (!svgMarkup || showSource) return;
    host.innerHTML = svgMarkup;
  }, [svgMarkup, showSource]);

  if (!mounted) {
    return (
      <div className="gz-explain-mermaid-block">
        <pre className="gz-explain-mermaid">{props.source}</pre>
      </div>
    );
  }

  return (
    <div className="gz-explain-mermaid-block">
      <div className="gz-explain-mermaid-toolbar">
        <button
          type="button"
          className="sdk-button secondary"
          onClick={() => setShowSource((value) => !value)}
        >
          {showSource ? "Show diagram" : "Show source"}
        </button>
        <button
          type="button"
          className="sdk-button secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(props.source);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {error ? <p className="muted gz-explain-mermaid-error">{error}</p> : null}
      {showSource || !svgMarkup ? (
        <pre className="gz-explain-mermaid">{props.source}</pre>
      ) : (
        <div ref={svgHostRef} className="gz-explain-mermaid-svg" />
      )}
    </div>
  );
}
