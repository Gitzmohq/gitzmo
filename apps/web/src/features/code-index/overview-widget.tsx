import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import { Flame, GitBranch, Shield } from "lucide-react";
import { EmptyState } from "#/components/illustrations";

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

function gradeTone(grade: string | null | undefined): string {
  const value = (grade ?? "").toUpperCase();
  if (value.startsWith("A")) return "good";
  if (value.startsWith("B")) return "ok";
  if (value.startsWith("C")) return "warn";
  if (value.startsWith("D") || value.startsWith("F")) return "bad";
  return "muted";
}

export function CodeHealthOverviewWidget(props: { orgSlug: string; data: unknown }) {
  const snapshot = asCodeHealthOverviewData(props.data);
  if (!snapshot) {
    return (
      <Panel title="Code health snapshot">
        <EmptyState illustration="indexing" size="sm" description="No indexed repositories yet." />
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
        <EmptyState
          illustration="indexing"
          animate
          size="sm"
          description="Index a repository to see health grades and hotspots."
        />
      </Panel>
    );
  }

  return (
    <Panel title="Code health snapshot" className="gz-overview-panel">
      <ul className="gz-overview-list">
        {snapshot.repos.slice(0, 5).map((repo) => (
          <li key={repo.repoId} className="gz-overview-list-item">
            <div className="gz-overview-list-main">
              <div className="gz-overview-title-row">
                <Link
                  to="/$org/repos/$repoId/map"
                  params={{ org: props.orgSlug, repoId: repo.repoId }}
                  className="gz-overview-link"
                >
                  {repo.fullName}
                </Link>
                <span className={`gz-health-pill tone-${gradeTone(repo.grade)}`}>
                  <Shield size={12} aria-hidden />
                  Grade {repo.grade ?? "n/a"}
                </span>
              </div>
              <div className="gz-overview-meta-row">
                <span className="gz-map-pill">
                  <GitBranch size={11} aria-hidden />
                  {repo.cycleCount} circular {repo.cycleCount === 1 ? "dependency" : "dependencies"}
                </span>
              </div>
            </div>
            {repo.hotspots.length ? (
              <div className="gz-overview-hotspots">
                <Flame size={12} aria-hidden />
                <span className="muted">Hotspots: {repo.hotspots.slice(0, 3).join(", ")}</span>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
