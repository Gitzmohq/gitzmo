import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import { Building2, GitBranch, Map as MapIcon, Network, Shield } from "lucide-react";
import { EmptyState } from "#/components/illustrations";
import { AppPageHeader } from "#/components/shell/app-page-header";

export type OrgHealthRepoItem = {
  repoId: string;
  fullName: string;
  healthGrade: string | null;
  healthScore: number | null;
  modularityScore: number | null;
  cycleCount: number;
  status: string | null;
  indexedAt: string | null;
};

export type OrgHealthPageProps = {
  orgSlug: string;
  items: OrgHealthRepoItem[];
};

function gradeTone(grade: string | null | undefined): string {
  const value = (grade ?? "").toUpperCase();
  if (value.startsWith("A")) return "good";
  if (value.startsWith("B")) return "ok";
  if (value.startsWith("C")) return "warn";
  if (value.startsWith("D") || value.startsWith("F")) return "bad";
  return "muted";
}

export function OrgHealthPage(props: OrgHealthPageProps) {
  return (
    <div className="page page-stack">
      <AppPageHeader
        title="Code health"
        description="Health and modularity scores for every enabled repository."
        breadcrumbs={[
          { label: "Overview", to: "/$org", params: { org: props.orgSlug } },
          { label: "Code health" },
        ]}
      />

      {props.items.length === 0 ? (
        <Panel className="gitzmo-panel">
          <EmptyState
            illustration="repos"
            title="No enabled repositories yet"
            description="Enable repositories in connections settings to see health scores."
            size="md"
          />
        </Panel>
      ) : (
        <ul className="repo-grid" aria-label="Repository health">
          {props.items.map((item) => (
            <li key={item.repoId}>
              <Panel className="gitzmo-panel repo-card">
                <div className="repo-card-top">
                  <div className="repo-card-main">
                    <Link
                      to="/$org/repos/$repoId"
                      params={{ org: props.orgSlug, repoId: item.repoId }}
                      className="gz-overview-link"
                    >
                      {item.fullName}
                    </Link>
                    <p className="muted tiny">
                      {item.status ? `Index ${item.status}` : "Not indexed yet"}
                      {item.indexedAt
                        ? ` · updated ${new Date(item.indexedAt).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div
                  className="gz-overview-meta-row"
                  style={{ marginTop: "0.75rem", gap: "0.75rem" }}
                >
                  <span className={`gz-health-pill tone-${gradeTone(item.healthGrade)}`}>
                    <Shield size={12} aria-hidden />
                    Health {item.healthScore ?? "n/a"}
                    {item.healthGrade ? ` (${item.healthGrade})` : ""}
                  </span>
                  <span className="gz-map-pill">
                    <Network size={12} aria-hidden />
                    Modularity {item.modularityScore ?? "n/a"}
                  </span>
                  <span className="gz-map-pill">
                    <GitBranch size={11} aria-hidden />
                    {item.cycleCount} cycle{item.cycleCount === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="button-row" style={{ marginTop: "1rem" }}>
                  <Link
                    to="/$org/repos/$repoId/modularity"
                    params={{ org: props.orgSlug, repoId: item.repoId }}
                    className="sdk-button"
                  >
                    <Network size={14} aria-hidden /> Modularity
                  </Link>
                  <Link
                    to="/$org/repos/$repoId/map"
                    params={{ org: props.orgSlug, repoId: item.repoId }}
                    className="gz-icon-button"
                    aria-label="Open map"
                    title="Map"
                  >
                    <MapIcon size={15} aria-hidden />
                  </Link>
                  <Link
                    to="/$org/repos/$repoId/city"
                    params={{ org: props.orgSlug, repoId: item.repoId }}
                    className="gz-icon-button"
                    aria-label="Open city"
                    title="City"
                  >
                    <Building2 size={15} aria-hidden />
                  </Link>
                </div>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
