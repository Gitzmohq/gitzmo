import { Badge, Panel } from "@gitzmo/ui";

type ReviewRun = {
  id: string;
  headSha: string;
  status: string;
  outcome: string | null;
  summary: string | null;
  findingCount: number;
  trigger: string;
  error: string | null;
  createdAt: Date | string;
  completedAt: Date | string | null;
};

function formatWhen(value: Date | string | null) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString();
}

export function ReviewHistoryPanel(props: {
  runs: ReviewRun[];
  loading?: boolean;
  error?: string | null;
}) {
  if (props.loading) {
    return (
      <Panel className="settings-panel gitzmo-panel">
        <p className="muted" role="status">
          Loading review history…
        </p>
      </Panel>
    );
  }

  if (props.error) {
    return (
      <Panel className="settings-panel gitzmo-panel">
        <p className="status-warn" role="alert">
          {props.error}
        </p>
      </Panel>
    );
  }

  return (
    <Panel className="settings-panel gitzmo-panel">
      <h2>AI review history</h2>
      <p className="muted tiny">Gitzmo review runs for this pull request.</p>
      {props.runs.length === 0 ? (
        <p className="muted empty-state">No AI reviews yet.</p>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="sr-only">AI review runs</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Status</th>
                <th scope="col">Outcome</th>
                <th scope="col">Findings</th>
                <th scope="col">Trigger</th>
                <th scope="col">SHA</th>
              </tr>
            </thead>
            <tbody>
              {props.runs.map((run) => (
                <tr key={run.id}>
                  <td>{formatWhen(run.createdAt)}</td>
                  <td>
                    <Badge>{run.status}</Badge>
                  </td>
                  <td>
                    <Badge>{run.outcome ?? "—"}</Badge>
                  </td>
                  <td>{run.findingCount}</td>
                  <td>{run.trigger}</td>
                  <td>
                    <code>{run.headSha.slice(0, 7)}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {props.runs[0]?.summary ? (
        <div className="stack-form" style={{ marginTop: "1rem" }}>
          <h3>Latest summary</h3>
          <p className="muted">{props.runs[0].summary}</p>
          {props.runs[0].error ? (
            <p className="status-warn" role="alert">
              {props.runs[0].error}
            </p>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
