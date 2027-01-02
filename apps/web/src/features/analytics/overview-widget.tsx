import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import { EmptyState } from "#/components/illustrations";
import { LazyChart, type LazyChartOption } from "./charts/lazy-chart";

export type AnalyticsOverviewData = {
  timeToFirstReviewMedianMs: number | null;
  timeToApprovalMedianMs: number | null;
  timeToMergeMedianMs: number | null;
  bottleneckCount: number;
  momentum: Array<{ date: string; merged: number; opened?: number }>;
  error?: string;
};

function formatDuration(ms: number | null): string {
  if (ms == null || Number.isNaN(ms)) return "n/a";
  const totalMinutes = Math.max(0, Math.round(ms / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function miniMomentumOption(
  points: Array<{ date: string; merged: number; opened?: number }>,
): LazyChartOption {
  return {
    tooltip: { trigger: "axis" },
    legend: { data: ["Merged", "Opened"], bottom: 0 },
    grid: { left: 36, right: 12, top: 16, bottom: 56 },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      axisLabel: { hideOverlap: true },
    },
    yAxis: { type: "value", minInterval: 1 },
    series: [
      { name: "Merged", type: "line", data: points.map((point) => point.merged), smooth: true },
      {
        name: "Opened",
        type: "line",
        data: points.map((point) => point.opened ?? 0),
        smooth: true,
      },
    ],
  };
}

function asAnalyticsOverviewData(data: unknown): AnalyticsOverviewData | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (!Array.isArray(record.momentum)) return null;
  return {
    timeToFirstReviewMedianMs:
      typeof record.timeToFirstReviewMedianMs === "number" ||
      record.timeToFirstReviewMedianMs === null
        ? (record.timeToFirstReviewMedianMs as number | null)
        : null,
    timeToApprovalMedianMs:
      typeof record.timeToApprovalMedianMs === "number" || record.timeToApprovalMedianMs === null
        ? (record.timeToApprovalMedianMs as number | null)
        : null,
    timeToMergeMedianMs:
      typeof record.timeToMergeMedianMs === "number" || record.timeToMergeMedianMs === null
        ? (record.timeToMergeMedianMs as number | null)
        : null,
    bottleneckCount: typeof record.bottleneckCount === "number" ? record.bottleneckCount : 0,
    momentum: record.momentum as AnalyticsOverviewData["momentum"],
    error: typeof record.error === "string" ? record.error : undefined,
  };
}

export function AnalyticsOverviewWidget(props: { orgSlug: string; data: unknown }) {
  const snapshot = asAnalyticsOverviewData(props.data);
  const error =
    props.data && typeof props.data === "object" && "error" in props.data
      ? String((props.data as { error?: unknown }).error ?? "")
      : "";
  if (!snapshot) {
    return (
      <Panel className="settings-panel gitzmo-panel overview-widget">
        <div className="panel-heading">
          <div>
            <h2>Analytics snapshot</h2>
            <p className="muted tiny">Review latency and repository momentum.</p>
          </div>
        </div>
        <EmptyState
          illustration={error ? "error" : "analytics"}
          size="sm"
          description={error || "Analytics data is not available yet."}
          role={error ? "alert" : "status"}
        />
      </Panel>
    );
  }

  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Analytics snapshot</h2>
          <p className="muted tiny">Median review flow and recent repository momentum.</p>
        </div>
        <Link to="/$org/analytics" params={{ org: props.orgSlug }} className="text-button">
          View full analytics
        </Link>
      </div>

      <ul className="gz-stat-row gz-stat-row-compact">
        <li>
          <div className="gz-stat">
            <p className="muted tiny">Time to first review</p>
            <p className="gz-stat-value gz-stat-value-sm">
              {formatDuration(snapshot.timeToFirstReviewMedianMs)}
            </p>
          </div>
        </li>
        <li>
          <div className="gz-stat">
            <p className="muted tiny">Time to approval</p>
            <p className="gz-stat-value gz-stat-value-sm">
              {formatDuration(snapshot.timeToApprovalMedianMs)}
            </p>
          </div>
        </li>
        <li>
          <div className="gz-stat">
            <p className="muted tiny">Time to merge</p>
            <p className="gz-stat-value gz-stat-value-sm">
              {formatDuration(snapshot.timeToMergeMedianMs)}
            </p>
          </div>
        </li>
        <li>
          <div className="gz-stat">
            <p className="muted tiny">Review bottlenecks</p>
            <p className="gz-stat-value gz-stat-value-sm">{snapshot.bottleneckCount}</p>
          </div>
        </li>
      </ul>

      {snapshot.momentum.length > 0 ? (
        <LazyChart
          option={miniMomentumOption(snapshot.momentum)}
          height={200}
          ariaLabel="Repository momentum"
        />
      ) : (
        <EmptyState
          illustration="chart"
          size="sm"
          description="Momentum appears after analytics backfill."
        />
      )}
    </Panel>
  );
}
