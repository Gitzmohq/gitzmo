import { Panel } from "@gitzmo/ui";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RelativeTime } from "#/components/ui/relative-time";
import { LazyChart, type LazyChartOption } from "./charts/lazy-chart";

export type AnalyticsBottleneckPr = {
  id: string;
  number: number;
  title: string;
  repoId: string;
  repoFullName: string;
  authorLogin: string | null;
  waitingSince: Date | string | null;
  requestedReviewers: string[];
  htmlUrl: string | null;
};

export type AnalyticsDurationMetric = {
  medianMs: number | null;
  p90Ms: number | null;
};

export type AnalyticsBackfillStatus = "idle" | "running" | "complete" | "error" | "needed";

export type AnalyticsHeatmapCell = {
  weekday: number;
  hour: number;
  value: number;
};

export type AnalyticsReviewerWorkload = {
  login: string;
  reviews: number;
  openAssigned: number;
};

export type AnalyticsKnowledgeRisk = {
  concentratedReviewer?: string | null;
  share?: number | null;
  note: string;
};

export type AnalyticsMomentumPoint = {
  date: string;
  merged: number;
  opened?: number;
};

export type AnalyticsDashboardProps = {
  orgSlug: string;
  orgName: string;
  bottleneckQueue: AnalyticsBottleneckPr[];
  metrics: {
    timeToFirstReview: AnalyticsDurationMetric;
    timeToApproval: AnalyticsDurationMetric;
    timeToMerge: AnalyticsDurationMetric;
    coveredFrom: string | null;
    coveredTo: string | null;
    backfillStatus: AnalyticsBackfillStatus;
    backfillMessage?: string | null;
  };
  heatmap: AnalyticsHeatmapCell[];
  reviewerWorkload: AnalyticsReviewerWorkload[];
  knowledgeRisk: AnalyticsKnowledgeRisk;
  momentum: AnalyticsMomentumPoint[];
  canBackfill?: boolean;
  backfillPending?: boolean;
  onBackfill?: () => void;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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

function heatmapOption(cells: AnalyticsHeatmapCell[]): LazyChartOption {
  const hours = Array.from({ length: 24 }, (_, hour) => `${hour}:00`);
  const data = cells.map((cell) => [cell.hour, cell.weekday, cell.value]);
  const max = cells.reduce((current, cell) => Math.max(current, cell.value), 0);
  return {
    tooltip: { position: "top" },
    grid: { left: 48, right: 16, top: 16, bottom: 48 },
    xAxis: { type: "category", data: hours, splitArea: { show: true } },
    yAxis: { type: "category", data: WEEKDAYS, splitArea: { show: true } },
    visualMap: {
      min: 0,
      max: Math.max(max, 1),
      calculable: true,
      orient: "horizontal",
      left: "center",
      bottom: 0,
    },
    series: [
      {
        type: "heatmap",
        data,
        emphasis: { itemStyle: { shadowBlur: 6, shadowColor: "rgba(0, 0, 0, 0.2)" } },
      },
    ],
  };
}

function workloadOption(rows: AnalyticsReviewerWorkload[]): LazyChartOption {
  return {
    tooltip: { trigger: "axis" },
    legend: { data: ["Reviews", "Open assigned"], bottom: 0 },
    grid: { left: 48, right: 16, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: rows.map((row) => row.login),
      axisLabel: { hideOverlap: true },
    },
    yAxis: { type: "value", minInterval: 1 },
    series: [
      { name: "Reviews", type: "bar", data: rows.map((row) => row.reviews) },
      { name: "Open assigned", type: "bar", data: rows.map((row) => row.openAssigned) },
    ],
  };
}

function momentumOption(points: AnalyticsMomentumPoint[]): LazyChartOption {
  return {
    tooltip: { trigger: "axis" },
    legend: { data: ["Merged", "Opened"], bottom: 0 },
    grid: { left: 48, right: 16, top: 24, bottom: 72 },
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

function backfillLabel(status: AnalyticsBackfillStatus): string {
  switch (status) {
    case "running":
      return "Backfill running";
    case "complete":
      return "Backfill complete";
    case "error":
      return "Backfill failed";
    case "needed":
      return "Backfill needed";
    default:
      return "Backfill idle";
  }
}

export function AnalyticsDashboard(props: AnalyticsDashboardProps) {
  const covered =
    props.metrics.coveredFrom && props.metrics.coveredTo
      ? `${props.metrics.coveredFrom} to ${props.metrics.coveredTo}`
      : "No covered range yet";

  return (
    <div className="page page-stack">
      <AppPageHeader
        title="Analytics"
        description={`Review flow and repository momentum for ${props.orgName}.`}
        breadcrumbs={[
          { label: props.orgName, to: "/$org", params: { org: props.orgSlug } },
          { label: "Analytics" },
        ]}
      />

      <Panel className="settings-panel gitzmo-panel">
        <div className="panel-heading">
          <div>
            <h2>Review bottleneck queue</h2>
            <p className="muted tiny">Open pull requests still waiting on a human review.</p>
          </div>
        </div>
        {props.bottleneckQueue.length === 0 ? (
          <p className="muted empty-state">No pull requests are waiting on review.</p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <caption className="sr-only">Pull requests waiting on review</caption>
              <thead>
                <tr>
                  <th scope="col">Pull request</th>
                  <th scope="col">Repository</th>
                  <th scope="col">Author</th>
                  <th scope="col">Waiting</th>
                  <th scope="col">Reviewers</th>
                </tr>
              </thead>
              <tbody>
                {props.bottleneckQueue.map((item) => (
                  <tr key={item.id}>
                    <td>
                      {item.htmlUrl ? (
                        <a
                          href={item.htmlUrl}
                          className="table-link"
                          target="_blank"
                          rel="noreferrer"
                        >
                          #{item.number} {item.title}
                        </a>
                      ) : (
                        <>
                          #{item.number} {item.title}
                        </>
                      )}
                    </td>
                    <td>{item.repoFullName}</td>
                    <td>{item.authorLogin ?? "unknown"}</td>
                    <td>
                      <RelativeTime value={item.waitingSince} />
                    </td>
                    <td>
                      {item.requestedReviewers.length > 0
                        ? item.requestedReviewers.join(", ")
                        : "Unassigned"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="settings-panel gitzmo-panel">
        <div className="panel-heading">
          <div>
            <h2>Cycle time</h2>
            <p className="muted tiny">
              Covered range: {covered}. {backfillLabel(props.metrics.backfillStatus)}.
            </p>
            {props.metrics.backfillMessage ? (
              <p className="muted tiny">{props.metrics.backfillMessage}</p>
            ) : null}
          </div>
          {props.canBackfill ? (
            <button
              type="button"
              className="sdk-button secondary"
              disabled={props.backfillPending || props.metrics.backfillStatus === "running"}
              onClick={() => props.onBackfill?.()}
            >
              {props.backfillPending || props.metrics.backfillStatus === "running"
                ? "Backfilling"
                : "Run backfill"}
            </button>
          ) : null}
        </div>
        <ul className="gz-stat-row">
          <li>
            <Panel className="gz-stat">
              <p className="muted tiny">Time to first human review</p>
              <p className="gz-stat-value">
                {formatDuration(props.metrics.timeToFirstReview.medianMs)}
              </p>
              <p className="muted tiny">
                p90 {formatDuration(props.metrics.timeToFirstReview.p90Ms)}
              </p>
            </Panel>
          </li>
          <li>
            <Panel className="gz-stat">
              <p className="muted tiny">Time to approval</p>
              <p className="gz-stat-value">
                {formatDuration(props.metrics.timeToApproval.medianMs)}
              </p>
              <p className="muted tiny">p90 {formatDuration(props.metrics.timeToApproval.p90Ms)}</p>
            </Panel>
          </li>
          <li>
            <Panel className="gz-stat">
              <p className="muted tiny">Time to merge</p>
              <p className="gz-stat-value">{formatDuration(props.metrics.timeToMerge.medianMs)}</p>
              <p className="muted tiny">p90 {formatDuration(props.metrics.timeToMerge.p90Ms)}</p>
            </Panel>
          </li>
        </ul>
      </Panel>

      <Panel className="settings-panel gitzmo-panel">
        <div className="panel-heading">
          <div>
            <h2>Weekday and hour activity</h2>
            <p className="muted tiny">When reviews and merges tend to land.</p>
          </div>
        </div>
        {props.heatmap.length === 0 ? (
          <p className="muted empty-state">No heatmap data for this range.</p>
        ) : (
          <LazyChart
            option={heatmapOption(props.heatmap)}
            height={320}
            ariaLabel="Weekday and hour heatmap"
          />
        )}
      </Panel>

      <Panel className="settings-panel gitzmo-panel">
        <div className="panel-heading">
          <div>
            <h2>Reviewer workload</h2>
            <p className="muted tiny">{props.knowledgeRisk.note}</p>
            {props.knowledgeRisk.concentratedReviewer ? (
              <p className="muted tiny">
                {props.knowledgeRisk.concentratedReviewer} holds{" "}
                {props.knowledgeRisk.share != null
                  ? `${Math.round(props.knowledgeRisk.share * 100)}%`
                  : "a large share"}{" "}
                of reviews.
              </p>
            ) : null}
          </div>
        </div>
        {props.reviewerWorkload.length === 0 ? (
          <p className="muted empty-state">No reviewer activity in this range.</p>
        ) : (
          <LazyChart
            option={workloadOption(props.reviewerWorkload)}
            height={280}
            ariaLabel="Reviewer workload bar chart"
          />
        )}
      </Panel>

      <Panel className="settings-panel gitzmo-panel">
        <div className="panel-heading">
          <div>
            <h2>Repository momentum</h2>
            <p className="muted tiny">Opened and merged pull requests over time.</p>
          </div>
        </div>
        {props.momentum.length === 0 ? (
          <p className="muted empty-state">No momentum data for this range.</p>
        ) : (
          <LazyChart
            option={momentumOption(props.momentum)}
            height={280}
            ariaLabel="Repository momentum line chart"
          />
        )}
      </Panel>
    </div>
  );
}
