import { Panel } from "@gitzmo/ui";
import { Sparkles } from "lucide-react";
import type { ExplanationView } from "#/lib/explain.functions";
import { ExplainMermaidBlock } from "./explain-mermaid";

export type ExplainPanelProps = {
  title?: string;
  scopeLabel: string;
  explanation: ExplanationView | null;
  tokenUsage?: { used: number; limit: number } | null;
  pending?: boolean;
  error?: string | null;
  onGenerate: () => void;
  onRegenerate?: () => void;
  /** When true, render without an outer Panel (for embedding in drawers). */
  embedded?: boolean;
  /** Hide the scope path line when the parent drawer already shows it. */
  hideScopeLabel?: boolean;
};

function looksLikePath(value: string) {
  if (value.includes("/")) return true;
  // File-like tokens only (avoid prose ending in a period).
  return /^[\w.@+-]+\.[a-z0-9]{1,10}$/i.test(value.trim());
}

function DetailList(props: {
  label: string;
  items: string[] | undefined;
  /** Truncate long paths instead of wrapping mid-token. */
  pathItems?: boolean;
}) {
  if (!props.items?.length) return null;
  return (
    <div className="gz-explain-section">
      <h4>{props.label}</h4>
      <ul>
        {props.items.map((item) => {
          const asPath = props.pathItems || looksLikePath(item);
          return (
            <li key={item} title={asPath ? item : undefined}>
              {asPath ? <span className="gz-explain-path-text">{item}</span> : item}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ExplainPanel(props: ExplainPanelProps) {
  const explanation = props.explanation;
  const isReady = explanation?.status === "ready";
  const isPending =
    props.pending || explanation?.status === "pending" || explanation?.status === "running";
  const isFailed = explanation?.status === "failed";

  const body = (
    <div className="gz-explain-panel" data-preview="explain-panel">
      <div className="gz-explain-head">
        <div className="gz-explain-head-copy">
          <p className="gz-explain-eyebrow">
            <Sparkles size={14} aria-hidden />
            Plain-English explanation
          </p>
          {!props.hideScopeLabel ? (
            <p className="gz-explain-scope" title={props.scopeLabel}>
              {props.scopeLabel}
            </p>
          ) : null}
        </div>
        <div className="gz-explain-actions">
          {isReady ? (
            <button
              type="button"
              className="sdk-button secondary"
              onClick={props.onRegenerate ?? props.onGenerate}
              disabled={isPending}
            >
              Regenerate
            </button>
          ) : (
            <button
              type="button"
              className="sdk-button"
              onClick={props.onGenerate}
              disabled={isPending}
            >
              {isPending ? "Generating…" : "Generate"}
            </button>
          )}
        </div>
      </div>

      {props.tokenUsage ? (
        <p className="muted gz-explain-budget">
          Org daily tokens: {props.tokenUsage.used.toLocaleString()} /{" "}
          {props.tokenUsage.limit.toLocaleString()}
        </p>
      ) : null}

      {props.error ? <p className="gz-explain-error">{props.error}</p> : null}
      {isFailed && explanation?.error ? (
        <p className="gz-explain-error">{explanation.error}</p>
      ) : null}

      {!explanation && !isPending ? (
        <p className="muted">
          Generate an explanation on demand. Nothing is auto-generated when you open this view.
        </p>
      ) : null}

      {isPending && !isReady ? (
        <p className="muted">Generating explanation with your org BYOK model…</p>
      ) : null}

      {isReady && explanation ? (
        <div className="gz-explain-body">
          {explanation.summary ? <p className="gz-explain-summary">{explanation.summary}</p> : null}
          {explanation.mermaidDiagram ? (
            <div className="gz-explain-section">
              <h4>Architecture diagram</h4>
              <ExplainMermaidBlock source={explanation.mermaidDiagram} />
            </div>
          ) : null}
          {explanation.details?.purpose ? (
            <div className="gz-explain-section">
              <h4>Purpose</h4>
              <p>{explanation.details.purpose}</p>
            </div>
          ) : null}
          <DetailList label="Responsibilities" items={explanation.details?.responsibilities} />
          {explanation.details?.dataFlow ? (
            <div className="gz-explain-section">
              <h4>Data flow</h4>
              <p>{explanation.details.dataFlow}</p>
            </div>
          ) : null}
          <DetailList pathItems label="Entry points" items={explanation.details?.entryPoints} />
          <DetailList label="Caveats" items={explanation.details?.caveats} />
          <p className="muted gz-explain-meta">
            Model {explanation.modelId}
            {explanation.inputTokens != null || explanation.outputTokens != null
              ? ` · ${(explanation.inputTokens ?? 0) + (explanation.outputTokens ?? 0)} tokens`
              : ""}
          </p>
        </div>
      ) : null}
    </div>
  );

  if (props.embedded) return body;
  return <Panel title={props.title ?? "Explain"}>{body}</Panel>;
}
