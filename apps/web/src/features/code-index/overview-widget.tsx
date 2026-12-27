import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";

export type CodeHealthOverviewData = {
  repos: Array<{
    repoId: string;
    fullName: string;
    grade: string | null;
    cycleCount: number;
    hotspots: string[];
  }>;
  error?: string;
};

function asCodeHealthOverviewData(data: unknown): CodeHealthOverviewData | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (!Array.isArray(record.repos)) return null;
  return {
    repos: record.repos as CodeHealthOverviewData["repos"],
    error: typeof record.error === "string" ? record.error : undefined,
  };
}

export function CodeHealthOverviewWidget(props: { orgSlug: string; data: unknown }) {
  const snapshot = asCodeHealthOverviewData(props.data);
  if (!snapshot) {
    return (
      <Panel title="Code health snapshot">
        <p className="muted">No indexed repositories yet.</p>
      </Panel>
    );
  }

  if (snapshot.error) {
    return (
      <Panel title="Code health snapshot">
        <p className="status-warn" role="alert">
          {snapshot.error}
        </p>
      </Panel>
    );
  }

  if (!snapshot.repos.length) {
    return (
      <Panel title="Code health snapshot">
        <p className="muted">Index a repository to see health grades and hotspots.</p>
      </Panel>
    );
  }

  return (
    <Panel title="Code health snapshot">
      <ul className="gz-overview-list">
        {snapshot.repos.slice(0, 5).map((repo) => (
          <li key={repo.repoId} className="gz-overview-list-item">
            <div className="gz-overview-list-main">
              <Link
                to="/$org/repos/$repoId/map"
                params={{ org: props.orgSlug, repoId: repo.repoId }}
                className="gz-overview-link"
              >
                {repo.fullName}
              </Link>
              <span className="muted">
                Grade {repo.grade ?? "n/a"} · {repo.cycleCount} circular{" "}
                {repo.cycleCount === 1 ? "dependency" : "dependencies"}
              </span>
            </div>
            {repo.hotspots.length ? (
              <p className="muted gz-overview-hotspots">
                Hotspots: {repo.hotspots.slice(0, 3).join(", ")}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
