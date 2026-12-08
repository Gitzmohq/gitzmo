import { Badge, Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";

type PullRequest = {
  id: string;
  number: number;
  title: string;
  state: string;
  authorLogin: string | null;
  checksStatus: string;
  htmlUrl: string | null;
  githubUpdatedAt: Date | string | null;
  updatedAt: Date | string;
};

function formatWhen(value: Date | string | null) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString();
}

export function PullRequestsPanel(props: {
  orgSlug?: string;
  repoId?: string;
  repoName: string;
  pullRequests: PullRequest[];
  loading?: boolean;
  error?: string | null;
}) {
  if (props.loading) {
    return (
      <Panel className="settings-panel gitzmo-panel">
        <p className="muted" role="status">
          Loading pull requests…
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
      <h2>Pull requests</h2>
      <p className="muted tiny">Recent PRs synced for {props.repoName}.</p>
      {props.pullRequests.length === 0 ? (
        <p className="muted empty-state">No pull requests synced yet.</p>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="sr-only">Pull requests for {props.repoName}</caption>
            <thead>
              <tr>
                <th scope="col">PR</th>
                <th scope="col">State</th>
                <th scope="col">Author</th>
                <th scope="col">Checks</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              {props.pullRequests.map((pr) => (
                <tr key={pr.id}>
                  <td>
                    {props.orgSlug && props.repoId ? (
                      <Link
                        to="/$org/repos/$repoId/pulls/$pullNumber"
                        params={{
                          org: props.orgSlug,
                          repoId: props.repoId,
                          pullNumber: String(pr.number),
                        }}
                        className="text-button"
                      >
                        #{pr.number} {pr.title}
                      </Link>
                    ) : pr.htmlUrl ? (
                      <a href={pr.htmlUrl} className="text-button" target="_blank" rel="noreferrer">
                        #{pr.number} {pr.title}
                      </a>
                    ) : (
                      <span>
                        #{pr.number} {pr.title}
                      </span>
                    )}
                  </td>
                  <td>
                    <Badge>{pr.state}</Badge>
                  </td>
                  <td>{pr.authorLogin ?? "—"}</td>
                  <td>
                    <Badge>{pr.checksStatus}</Badge>
                  </td>
                  <td>{formatWhen(pr.githubUpdatedAt ?? pr.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
