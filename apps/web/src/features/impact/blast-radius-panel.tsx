import { Panel } from "@gitzmo/ui";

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

  return (
    <Panel title="Blast radius">
      <div className="gz-impact-stack">
        <div className="gz-impact-summary">
          <span className={`gitzmo-badge gz-risk-${impact.riskLevel ?? "low"}`}>
            Risk: {impact.riskLevel ?? "n/a"}
          </span>
          <p>{summaryText(impact.summaryJson) || "Impact computed for this head SHA."}</p>
          {impact.computedAt ? (
            <p className="muted">Computed {new Date(impact.computedAt).toLocaleString()}</p>
          ) : null}
        </div>

        <section>
          <h3>Affected files (1-hop)</h3>
          <ul className="gz-impact-list">
            {hop1.slice(0, 40).map((path) => (
              <li key={path}>{path}</li>
            ))}
            {!hop1.length ? <li className="muted">None</li> : null}
          </ul>
        </section>

        <section>
          <h3>Affected files (2-hop)</h3>
          <ul className="gz-impact-list">
            {hop2.slice(0, 40).map((path) => (
              <li key={path}>{path}</li>
            ))}
            {!hop2.length ? <li className="muted">None</li> : null}
          </ul>
        </section>

        {cycles.length ? (
          <section>
            <h3>New cycle warnings</h3>
            <ul className="gz-impact-list">
              {cycles.slice(0, 10).map((cycle) => (
                <li key={cycle.join(">")}>{cycle.join(" → ")}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <h3>Affected tests</h3>
          <ul className="gz-impact-list">
            {tests.slice(0, 30).map((path) => (
              <li key={path}>{path}</li>
            ))}
            {!tests.length ? <li className="muted">None detected</li> : null}
          </ul>
        </section>

        <section>
          <h3>Suggested reviewers</h3>
          <ul className="gz-impact-list">
            {reviewers.slice(0, 8).map((reviewer) => (
              <li key={reviewer.login}>
                @{reviewer.login}
                {reviewer.reason ? <span className="muted"> · {reviewer.reason}</span> : null}
              </li>
            ))}
            {!reviewers.length ? <li className="muted">No ownership signal yet</li> : null}
          </ul>
        </section>
      </div>
    </Panel>
  );
}
