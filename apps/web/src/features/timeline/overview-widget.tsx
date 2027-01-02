import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import { EmptyState } from "#/components/illustrations";
import { Badge } from "#/components/ui/badge";
import { RelativeTime } from "#/components/ui/relative-time";

export type TimelineOverviewItem = {
  id: string;
  number: number;
  title: string;
  repoId: string;
  repoFullName: string;
  authorLogin: string | null;
  mergedAt: string | Date;
  labels: string[];
};

export type TimelineOverviewData = {
  items: TimelineOverviewItem[];
  error?: string;
};

function asTimelineOverviewData(data: unknown): TimelineOverviewData {
  if (!data || typeof data !== "object") return { items: [] };
  const record = data as Record<string, unknown>;
  const items = Array.isArray(record.items) ? (record.items as TimelineOverviewItem[]) : [];
  return {
    items,
    error: typeof record.error === "string" ? record.error : undefined,
  };
}

export function TimelineOverviewWidget(props: { orgSlug: string; data: unknown }) {
  const data = asTimelineOverviewData(props.data);
  const items = data.items;
  const error = data.error;

  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Recently shipped</h2>
          <p className="muted tiny">Merged pull requests across the org in the last 14 days.</p>
        </div>
        <Link to="/$org/timeline" params={{ org: props.orgSlug }} className="text-button">
          View full timeline
        </Link>
      </div>

      {error ? (
        <p className="status-warn" role="alert">
          {error}
        </p>
      ) : items.length === 0 ? (
        <EmptyState illustration="pulls" size="sm" description="No merges in the last 14 days." />
      ) : (
        <ul className="overview-list">
          {items.map((item) => (
            <li key={item.id} className="overview-list-item">
              <div className="overview-list-main">
                <Link
                  to="/$org/repos/$repoId/pulls/$pullNumber"
                  params={{
                    org: props.orgSlug,
                    repoId: item.repoId,
                    pullNumber: String(item.number),
                  }}
                  className="overview-list-title"
                >
                  #{item.number} {item.title}
                </Link>
                <p className="muted tiny">
                  {item.repoFullName}
                  {item.authorLogin ? ` · ${item.authorLogin}` : ""}
                  {" · "}
                  <RelativeTime value={item.mergedAt} />
                </p>
              </div>
              {item.labels.length > 0 ? (
                <div className="overview-label-row">
                  {item.labels.map((label) => (
                    <Badge key={label} variant="secondary">
                      {label}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
