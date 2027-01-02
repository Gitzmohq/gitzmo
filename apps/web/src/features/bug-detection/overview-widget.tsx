import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import { EmptyState } from "#/components/illustrations";
import { LastBugScanLabel } from "./bugs-page";

export type BugsOverviewData = {
  openCritical: number;
  openHigh: number;
  confirmed: number;
  fixed: number;
  open: number;
  total: number;
  topLanguages: Array<{ name: string; count: number }>;
  topVerifiers: Array<{ name: string; count: number }>;
  lastScanAt: string | null;
  error?: string;
};

function asBugsOverviewData(data: unknown): BugsOverviewData | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (typeof record.openCritical !== "number" || typeof record.openHigh !== "number") {
    return null;
  }
  return {
    openCritical: record.openCritical,
    openHigh: record.openHigh,
    confirmed: typeof record.confirmed === "number" ? record.confirmed : 0,
    fixed: typeof record.fixed === "number" ? record.fixed : 0,
    open: typeof record.open === "number" ? record.open : 0,
    total: typeof record.total === "number" ? record.total : 0,
    topLanguages: Array.isArray(record.topLanguages)
      ? (record.topLanguages as BugsOverviewData["topLanguages"])
      : [],
    topVerifiers: Array.isArray(record.topVerifiers)
      ? (record.topVerifiers as BugsOverviewData["topVerifiers"])
      : [],
    lastScanAt: typeof record.lastScanAt === "string" ? record.lastScanAt : null,
    error: typeof record.error === "string" ? record.error : undefined,
  };
}

function formatTopList(items: Array<{ name: string; count: number }>): string {
  if (items.length === 0) return "none yet";
  return items.map((item) => `${item.name} (${item.count})`).join(", ");
}

export function BugsOverviewWidget(props: { orgSlug: string; data: unknown }) {
  const snapshot = asBugsOverviewData(props.data);
  const error =
    props.data && typeof props.data === "object" && "error" in props.data
      ? String((props.data as { error?: unknown }).error ?? "")
      : "";

  if (!snapshot) {
    return (
      <Panel className="settings-panel gitzmo-panel overview-widget">
        <div className="panel-heading">
          <div>
            <h2>Bugs</h2>
            <p className="muted tiny">Evidence-gated findings across the organization.</p>
          </div>
        </div>
        <EmptyState
          illustration={error ? "error" : "bugs"}
          size="sm"
          description={error || "Bug detection data is not available yet."}
          role={error ? "alert" : "status"}
        />
      </Panel>
    );
  }

  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Bugs</h2>
          <p className="muted tiny">Evidence-gated findings across the organization.</p>
        </div>
        <Link to="/$org/repos" params={{ org: props.orgSlug }} className="text-button">
          View repositories
        </Link>
      </div>

      {snapshot.error ? (
        <p className="status-warn" role="alert">
          {snapshot.error}
        </p>
      ) : (
        <>
          <ul className="gz-stat-row gz-stat-row-compact">
            <li>
              <div className="gz-stat">
                <p className="muted tiny">Open critical</p>
                <p className="gz-stat-value gz-stat-value-sm">{snapshot.openCritical}</p>
              </div>
            </li>
            <li>
              <div className="gz-stat">
                <p className="muted tiny">Open high</p>
                <p className="gz-stat-value gz-stat-value-sm">{snapshot.openHigh}</p>
              </div>
            </li>
            <li>
              <div className="gz-stat">
                <p className="muted tiny">Confirmed</p>
                <p className="gz-stat-value gz-stat-value-sm">{snapshot.confirmed}</p>
              </div>
            </li>
            <li>
              <div className="gz-stat">
                <p className="muted tiny">Fixed</p>
                <p className="gz-stat-value gz-stat-value-sm">{snapshot.fixed}</p>
              </div>
            </li>
          </ul>

          <div className="mt-3 flex flex-col gap-1">
            <LastBugScanLabel value={snapshot.lastScanAt} prefix="Last org bug scan" />
            <p className="muted tiny">Languages: {formatTopList(snapshot.topLanguages)}</p>
            <p className="muted tiny">Verifiers: {formatTopList(snapshot.topVerifiers)}</p>
          </div>
        </>
      )}
    </Panel>
  );
}
