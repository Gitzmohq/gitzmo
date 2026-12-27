import { Panel } from "@gitzmo/ui";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  CircleDot,
  FileCode2,
  FlaskConical,
  GitPullRequest,
  UserRound,
} from "lucide-react";
import { type ReactNode, useState } from "react";

export type PullImpactView = {
  id: string;
  status: string;
  riskLevel: string | null;
  headSha: string;
  baseSha: string | null;
  summaryJson: unknown;
  affectedFilesJson: unknown;
  newCyclesJson: unknown;
  affectedTestsJson: unknown;
  suggestedReviewersJson: unknown;
  error: string | null;
  computedAt: string | null;
} | null;

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function asCycles(value: unknown): string[][] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) =>
      Array.isArray(item) ? item.filter((x): x is string => typeof x === "string") : [],
    )
    .filter((cycle) => cycle.length > 0);
}

function asReviewers(value: unknown): Array<{ login: string; reason?: string; score?: number }> {
  if (!Array.isArray(value)) return [];
  const out: Array<{ login: string; reason?: string; score?: number }> = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record.login !== "string") continue;
    out.push({
      login: record.login,
      ...(typeof record.reason === "string" ? { reason: record.reason } : {}),
      ...(typeof record.score === "number" ? { score: record.score } : {}),
    });
  }
  return out;
}

function summaryText(summaryJson: unknown): string {
  if (typeof summaryJson === "string") return summaryJson;
  if (summaryJson && typeof summaryJson === "object" && "summary" in summaryJson) {
    const text = (summaryJson as { summary?: unknown }).summary;
    if (typeof text === "string") return text;
  }
  return "";
}

function fileExt(path: string): string {
  const base = path.split("/").pop() ?? path;
  const idx = base.lastIndexOf(".");
  if (idx <= 0) return "file";
  return base.slice(idx + 1).toLowerCase();
}

function basename(path: string): string {
  return path.split("/").pop() ?? path;
}

function FileRow(props: { path: string; hop: 1 | 2 }) {
  return (
    <li className="gz-impact-file-row">
      <span className={`gz-impact-file-badge hop-${props.hop}`}>{props.hop}-hop</span>
      <span className="gz-impact-file-ext">{fileExt(props.path)}</span>
      <div className="gz-impact-file-meta">
        <span className="gz-impact-file-name" title={props.path}>
          {basename(props.path)}
        </span>
        <span className="muted tiny">{props.path}</span>
      </div>
    </li>
  );
}

function CollapsibleSection(props: {
  title: string;
  count: number;
  icon: ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(props.defaultOpen ?? true);
  return (
    <section className="gz-impact-section">
      <button
        type="button"
        className="gz-impact-section-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="gz-impact-section-title">
          {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
          {props.icon}
          {props.title}
        </span>
        <span className="gz-map-pill">{props.count}</span>
      </button>
      {open ? <div className="gz-impact-section-body">{props.children}</div> : null}
    </section>
  );
}

export function BlastRadiusPanel(props: { impact: PullImpactView }) {
  const impact = props.impact;
  if (!impact) {
    return (
      <Panel title="Blast radius">
        <p className="muted">
          Impact has not been computed for this pull request yet. It runs when the impact module is
          enabled and a code index snapshot is available.
        </p>
      </Panel>
    );
  }

  if (impact.status === "error") {
    return (
      <Panel title="Blast radius">
        <p className="status-warn" role="alert">
          {impact.error ?? "Impact computation failed."}
        </p>
      </Panel>
    );
  }

  if (impact.status !== "ready") {
    return (
      <Panel title="Blast radius">
        <p className="muted">Impact status: {impact.status}</p>
      </Panel>
    );
  }

  const affected =
    impact.affectedFilesJson && typeof impact.affectedFilesJson === "object"
      ? (impact.affectedFilesJson as { hop1?: unknown; hop2?: unknown })
      : {};
  const hop1 = asStringArray(affected.hop1);
  const hop2 = asStringArray(affected.hop2);
  const cycles = asCycles(impact.newCyclesJson);
  const tests = asStringArray(impact.affectedTestsJson);
  const reviewers = asReviewers(impact.suggestedReviewersJson);
  const risk = (impact.riskLevel ?? "low").toLowerCase();
  const rings = [
    { label: "Changed", value: Math.max(1, Math.min(hop1.length, 8)), tone: "core" },
    { label: "1-hop", value: hop1.length, tone: "hop1" },
    { label: "2-hop", value: hop2.length, tone: "hop2" },
  ];

  return (
    <Panel title="Blast radius" className="gz-impact-panel">
      <div className="gz-impact-stack">
        <div className={`gz-impact-hero risk-${risk}`}>
          <div className="gz-impact-hero-main">
            <div className="gz-impact-risk-row">
              <span className={`gitzmo-badge gz-risk-${risk}`}>
                <AlertTriangle size={13} aria-hidden />
                Risk: {impact.riskLevel ?? "n/a"}
              </span>
              <span className="muted tiny" title={impact.headSha}>
                head {impact.headSha.slice(0, 7)}
              </span>
            </div>
            <p className="gz-impact-summary-text">
              {summaryText(impact.summaryJson) || "Impact computed for this head SHA."}
            </p>
            {impact.computedAt ? (
              <p className="muted tiny">Computed {new Date(impact.computedAt).toLocaleString()}</p>
            ) : null}
          </div>

          <div className="gz-impact-rings" aria-hidden>
            {rings.map((ring) => (
              <div key={ring.label} className={`gz-impact-ring tone-${ring.tone}`}>
                <strong>{ring.value}</strong>
                <span>{ring.label}</span>
              </div>
            ))}
          </div>
        </div>

        {cycles.length ? (
          <div className="gz-impact-cycle-callout" role="alert">
            <div className="gz-impact-cycle-head">
              <AlertTriangle size={16} aria-hidden />
              <strong>New circular dependencies</strong>
              <span className="gz-map-pill accent">{cycles.length}</span>
            </div>
            <ul className="gz-impact-cycle-list">
              {cycles.slice(0, 6).map((cycle) => (
                <li key={cycle.join(">")}>
                  <CircleDot size={12} aria-hidden />
                  <code>{cycle.join(" → ")}</code>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <CollapsibleSection
          title="Affected files (1-hop)"
          count={hop1.length}
          icon={<FileCode2 size={14} aria-hidden />}
          defaultOpen
        >
          <ul className="gz-impact-file-list">
            {hop1.slice(0, 40).map((path) => (
              <FileRow key={path} path={path} hop={1} />
            ))}
            {!hop1.length ? <li className="muted">None</li> : null}
          </ul>
        </CollapsibleSection>

        <CollapsibleSection
          title="Affected files (2-hop)"
          count={hop2.length}
          icon={<GitPullRequest size={14} aria-hidden />}
          defaultOpen={hop2.length > 0 && hop2.length <= 20}
        >
          <ul className="gz-impact-file-list">
            {hop2.slice(0, 40).map((path) => (
              <FileRow key={path} path={path} hop={2} />
            ))}
            {!hop2.length ? <li className="muted">None</li> : null}
          </ul>
        </CollapsibleSection>

        <CollapsibleSection
          title="Affected tests"
          count={tests.length}
          icon={<FlaskConical size={14} aria-hidden />}
          defaultOpen={tests.length > 0}
        >
          <ul className="gz-impact-file-list">
            {tests.slice(0, 30).map((path) => (
              <li key={path} className="gz-impact-file-row">
                <span className="gz-impact-file-badge hop-test">test</span>
                <span className="gz-impact-file-ext">{fileExt(path)}</span>
                <div className="gz-impact-file-meta">
                  <span className="gz-impact-file-name" title={path}>
                    {basename(path)}
                  </span>
                  <span className="muted tiny">{path}</span>
                </div>
              </li>
            ))}
            {!tests.length ? <li className="muted">None detected</li> : null}
          </ul>
        </CollapsibleSection>

        <CollapsibleSection
          title="Suggested reviewers"
          count={reviewers.length}
          icon={<UserRound size={14} aria-hidden />}
          defaultOpen
        >
          <div className="gz-impact-reviewer-grid">
            {reviewers.slice(0, 8).map((reviewer) => (
              <article key={reviewer.login} className="gz-impact-reviewer-card">
                <div className="gz-impact-reviewer-avatar" aria-hidden>
                  {reviewer.login.slice(0, 2).toUpperCase()}
                </div>
                <div className="gz-impact-reviewer-body">
                  <strong>@{reviewer.login}</strong>
                  {typeof reviewer.score === "number" ? (
                    <span className="muted tiny">score {reviewer.score.toFixed(1)}</span>
                  ) : null}
                  {reviewer.reason ? (
                    <span className="gz-map-pill accent">{reviewer.reason}</span>
                  ) : (
                    <span className="gz-map-pill">ownership signal</span>
                  )}
                </div>
              </article>
            ))}
            {!reviewers.length ? <p className="muted">No ownership signal yet</p> : null}
          </div>
        </CollapsibleSection>
      </div>
    </Panel>
  );
}
