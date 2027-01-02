import type { AnalyticsRangePreset } from "@gitzmo/analytics";
import { Panel } from "@gitzmo/ui";
import { EmptyState } from "#/components/illustrations";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RelativeTime } from "#/components/ui/relative-time";
import {
  type WorkspaceFilterOption,
  WorkspaceFilterSelect,
} from "#/features/workspace/workspace-filters-ui";
import {
  aiUsageOption,
  bugTrendOption,
  churnOption,
  ciTrendOption,
  contributorOption,
  heatmapOption,
  namedCountBarOption,
  namedCountPieOption,
  repoComparisonOption,
  throughputOption,
  workflowDurationOption,
  workloadOption,
} from "./charts/analytics-chart-options";
import { LazyChart, useAnalyticsChartTheme } from "./charts/lazy-chart";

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
  count?: number;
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
  share?: number;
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

export type AnalyticsFilters = {
  rangePreset: AnalyticsRangePreset;
  from?: string;
  to?: string;
  repoId?: string;
};

export type AnalyticsDashboardProps = {
  orgSlug: string;
  orgName: string;
  scope: "org" | "repo";
  repoName?: string | null;
  filters: AnalyticsFilters;
  repoOptions: WorkspaceFilterOption[];
  bottleneckQueue: AnalyticsBottleneckPr[];
  metrics: {
    timeToFirstReview: AnalyticsDurationMetric;
    timeToApproval: AnalyticsDurationMetric;
    timeToMerge: AnalyticsDurationMetric;
    reviewTurnaround: AnalyticsDurationMetric;
    prsOpened: number;
    prsMerged: number;
    prsClosed: number;
    commentsPerPr: number | null;
    commentsTotal: number;
    reviewsTotal: number;
    commitsTotal: number;
    ciPassRate: number | null;
    avgCiDurationSeconds: number | null;
    aiReviews: number;
    aiFindings: number;
    aiCostUsd: number;
    promptTokens: number;
    completionTokens: number;
    bugsOpened: number;
    bugsResolved: number;
    coveredFrom: string | null;
    coveredTo: string | null;
    backfillStatus: AnalyticsBackfillStatus;
    backfillMessage?: string | null;
  };
  heatmap: AnalyticsHeatmapCell[];
  reviewerWorkload: AnalyticsReviewerWorkload[];
  knowledgeRisk: AnalyticsKnowledgeRisk;
  momentum: AnalyticsMomentumPoint[];
  throughput: Array<{ date: string; opened: number; merged: number; closed: number }>;
  churn: Array<{ date: string; additions: number; deletions: number }>;
  ciTrend: Array<{
    date: string;
    successes: number;
    failures: number;
    passRate: number | null;
    avgDurationSeconds: number | null;
  }>;
  aiUsage: Array<{ date: string; reviews: number; findings: number; costUsd: number }>;
  bugTrend: Array<{ date: string; opened: number; resolved: number }>;
  prSizeDistribution: Array<{ bucket: string; count: number }>;
  contributorLeaderboard: Array<{
    login: string;
    commits: number;
    prsOpened: number;
    prsMerged: number;
    reviews: number;
    score: number;
  }>;
  slowestWorkflows: Array<{
    name: string;
    runs: number;
    failures: number;
    failRate: number;
    avgDurationSeconds: number | null;
    flakeCount: number;
  }>;
  flakiestWorkflows: Array<{
    name: string;
    runs: number;
    failures: number;
    failRate: number;
    avgDurationSeconds: number | null;
    flakeCount: number;
  }>;
  aiVerdicts: Array<{ name: string; count: number }>;
  aiFindingSeverities: Array<{ name: string; count: number }>;
  bugSeverities: Array<{ name: string; count: number }>;
  bugCategories: Array<{ name: string; count: number }>;
  repoComparisons: Array<{
    repoId: string;
    repoFullName: string;
    prsOpened: number;
    prsMerged: number;
    commits: number;
    ciPassRate: number | null;
    aiReviews: number;
    bugsOpened: number;
    medianMergeSeconds: number | null;
  }>;
  canBackfill?: boolean;
  backfillPending?: boolean;
  onBackfill?: () => void;
  onFiltersChange?: (next: AnalyticsFilters) => void;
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

function formatSeconds(seconds: number | null): string {
  if (seconds == null || Number.isNaN(seconds)) return "n/a";
  return formatDuration(seconds * 1000);
}

function formatPercent(value: number | null): string {
  if (value == null || Number.isNaN(value)) return "n/a";
  return `${Math.round(value * 100)}%`;
}

function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "$0";
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

function formatNumber(value: number | null, digits = 1): string {
  if (value == null || Number.isNaN(value)) return "n/a";
  return Number.isInteger(value) ? String(value) : value.toFixed(digits);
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

function ChartEmpty({ message }: { message: string }) {
  return <EmptyState illustration="chart" size="sm" description={message} />;
}

function hasSeriesActivity(points: Array<Record<string, number | null | string>>): boolean {
  return points.some((point) =>
    Object.entries(point).some(([key, value]) => {
      if (key === "date") return false;
      return typeof value === "number" && value > 0;
    }),
  );
}

export function AnalyticsDashboard(props: AnalyticsDashboardProps) {
  const theme = useAnalyticsChartTheme();
  const covered =
    props.metrics.coveredFrom && props.metrics.coveredTo
      ? `${props.metrics.coveredFrom.slice(0, 10)} to ${props.metrics.coveredTo.slice(0, 10)}`
      : "No covered range yet";

  const title = props.scope === "repo" ? "Repository analytics" : "Analytics";
  const description =
    props.scope === "repo"
      ? `Throughput, review flow, CI, and AI signals for ${props.repoName ?? "this repository"}.`
      : `Workspace throughput, review flow, CI, AI usage, and repository comparisons for ${props.orgName}.`;

  const breadcrumbs =
    props.scope === "repo"
      ? [
          {
            label: props.orgName,
            to: "/$org",
            params: { org: props.orgSlug } as Record<string, string>,
          },
          {
            label: props.repoName ?? "Repository",
            to: "/$org/repos/$repoId",
            params: {
              org: props.orgSlug,
              repoId: props.filters.repoId ?? "",
            } as Record<string, string>,
          },
          { label: "Analytics" },
        ]
      : [
          {
            label: props.orgName,
            to: "/$org",
            params: { org: props.orgSlug } as Record<string, string>,
          },
          { label: "Analytics" },
        ];

  const updateFilters = (patch: Partial<AnalyticsFilters>) => {
    props.onFiltersChange?.({ ...props.filters, ...patch });
  };

  return (
    <div className="page page-stack analytics-page">
      <AppPageHeader title={title} description={description} breadcrumbs={breadcrumbs} />

      <Panel className="settings-panel gitzmo-panel analytics-filters-panel">
        <div className="gz-workspace-filters analytics-filters">
          <div className="gz-workspace-filters-controls">
            <WorkspaceFilterSelect
              aria-label="Date range"
              value={props.filters.rangePreset}
              options={[
                { value: "7d", label: "Last 7 days" },
                { value: "30d", label: "Last 30 days" },
                { value: "90d", label: "Last 90 days" },
                { value: "custom", label: "Custom range" },
              ]}
              onValueChange={(value) =>
                updateFilters({ rangePreset: value as AnalyticsRangePreset })
              }
            />
            {props.scope === "org" ? (
              <WorkspaceFilterSelect
                aria-label="Repository"
                value={props.filters.repoId ?? "all"}
                options={[{ value: "all", label: "All repositories" }, ...props.repoOptions]}
                onValueChange={(value) =>
                  updateFilters({ repoId: value === "all" ? undefined : value })
                }
              />
            ) : null}
            {props.filters.rangePreset === "custom" ? (
              <>
                <label className="analytics-date-field">
                  <span className="muted tiny">From</span>
                  <input
                    type="date"
                    value={props.filters.from ?? ""}
                    onChange={(event) => updateFilters({ from: event.target.value || undefined })}
                  />
                </label>
                <label className="analytics-date-field">
                  <span className="muted tiny">To</span>
                  <input
                    type="date"
                    value={props.filters.to ?? ""}
                    onChange={(event) => updateFilters({ to: event.target.value || undefined })}
                  />
                </label>
              </>
            ) : null}
          </div>
          <p className="muted tiny analytics-range-label">
            Showing {props.filters.from ?? props.metrics.coveredFrom?.slice(0, 10) ?? "start"} to{" "}
            {props.filters.to ?? "today"}
          </p>
        </div>
      </Panel>

      <ul className="gz-stat-row gz-stat-row-4 analytics-summary-stats">
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">PRs opened</p>
            <p className="gz-stat-value">{props.metrics.prsOpened}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">PRs merged</p>
            <p className="gz-stat-value">{props.metrics.prsMerged}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">CI pass rate</p>
            <p className="gz-stat-value">{formatPercent(props.metrics.ciPassRate)}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">AI review cost</p>
            <p className="gz-stat-value">{formatUsd(props.metrics.aiCostUsd)}</p>
          </Panel>
        </li>
      </ul>

      <div className="analytics-grid">
        <Panel className="settings-panel gitzmo-panel analytics-span-2">
          <div className="panel-heading">
            <div>
              <h2>PR throughput</h2>
              <p className="muted tiny">Opened, merged, and closed pull requests over time.</p>
            </div>
          </div>
          {hasSeriesActivity(props.throughput) ? (
            <LazyChart
              option={throughputOption(props.throughput, theme)}
              height={300}
              ariaLabel="Pull request throughput"
            />
          ) : (
            <ChartEmpty message="No pull request throughput in this range." />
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
              <div className="gz-stat">
                <p className="muted tiny">Time to first review</p>
                <p className="gz-stat-value gz-stat-value-sm">
                  {formatDuration(props.metrics.timeToFirstReview.medianMs)}
                </p>
                <p className="muted tiny">
                  p90 {formatDuration(props.metrics.timeToFirstReview.p90Ms)}
                </p>
              </div>
            </li>
            <li>
              <div className="gz-stat">
                <p className="muted tiny">Time to approval</p>
                <p className="gz-stat-value gz-stat-value-sm">
                  {formatDuration(props.metrics.timeToApproval.medianMs)}
                </p>
                <p className="muted tiny">
                  p90 {formatDuration(props.metrics.timeToApproval.p90Ms)}
                </p>
              </div>
            </li>
            <li>
              <div className="gz-stat">
                <p className="muted tiny">Time to merge</p>
                <p className="gz-stat-value gz-stat-value-sm">
                  {formatDuration(props.metrics.timeToMerge.medianMs)}
                </p>
                <p className="muted tiny">p90 {formatDuration(props.metrics.timeToMerge.p90Ms)}</p>
              </div>
            </li>
            <li>
              <div className="gz-stat">
                <p className="muted tiny">Review turnaround</p>
                <p className="gz-stat-value gz-stat-value-sm">
                  {formatDuration(props.metrics.reviewTurnaround.medianMs)}
                </p>
                <p className="muted tiny">
                  p90 {formatDuration(props.metrics.reviewTurnaround.p90Ms)}
                </p>
              </div>
            </li>
          </ul>
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>PR size distribution</h2>
              <p className="muted tiny">Additions plus deletions for PRs in range.</p>
            </div>
          </div>
          {props.prSizeDistribution.some((row) => row.count > 0) ? (
            <LazyChart
              option={namedCountPieOption(
                props.prSizeDistribution.map((row) => ({ name: row.bucket, count: row.count })),
                theme,
              )}
              height={280}
              ariaLabel="Pull request size distribution"
            />
          ) : (
            <ChartEmpty message="No PR size data in this range." />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel analytics-span-2">
          <div className="panel-heading">
            <div>
              <h2>Code churn</h2>
              <p className="muted tiny">Additions and deletions across pull requests.</p>
            </div>
          </div>
          {hasSeriesActivity(props.churn) ? (
            <LazyChart
              option={churnOption(props.churn, theme)}
              height={280}
              ariaLabel="Code churn over time"
            />
          ) : (
            <ChartEmpty message="No churn data in this range." />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel analytics-span-2">
          <div className="panel-heading">
            <div>
              <h2>Weekday and hour activity</h2>
              <p className="muted tiny">When opens, reviews, and commits tend to land.</p>
            </div>
          </div>
          {props.heatmap.some((cell) => cell.value > 0) ? (
            <LazyChart
              option={heatmapOption(props.heatmap, theme)}
              height={320}
              ariaLabel="Weekday and hour heatmap"
            />
          ) : (
            <ChartEmpty message="No heatmap data for this range." />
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
            <ChartEmpty message="No reviewer activity in this range." />
          ) : (
            <LazyChart
              option={workloadOption(props.reviewerWorkload, theme)}
              height={280}
              ariaLabel="Reviewer workload bar chart"
            />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>Contributor leaderboard</h2>
              <p className="muted tiny">
                Commits, PRs, and reviews. Avg comments per PR:{" "}
                {formatNumber(props.metrics.commentsPerPr)}.
              </p>
            </div>
          </div>
          {props.contributorLeaderboard.length === 0 ? (
            <ChartEmpty message="No contributor activity in this range." />
          ) : (
            <LazyChart
              option={contributorOption(props.contributorLeaderboard, theme)}
              height={280}
              ariaLabel="Contributor leaderboard"
            />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel analytics-span-2">
          <div className="panel-heading">
            <div>
              <h2>CI pass rate and volume</h2>
              <p className="muted tiny">
                Average duration {formatSeconds(props.metrics.avgCiDurationSeconds)}.
              </p>
            </div>
          </div>
          {hasSeriesActivity(props.ciTrend) ? (
            <LazyChart
              option={ciTrendOption(props.ciTrend, theme)}
              height={300}
              ariaLabel="CI pass rate trend"
            />
          ) : (
            <ChartEmpty message="No CI runs in this range." />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>Slowest workflows</h2>
              <p className="muted tiny">Average duration by workflow name.</p>
            </div>
          </div>
          {props.slowestWorkflows.length === 0 ? (
            <ChartEmpty message="No workflow duration data yet." />
          ) : (
            <LazyChart
              option={workflowDurationOption(props.slowestWorkflows, theme)}
              height={280}
              ariaLabel="Slowest workflows"
            />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>Flakiest workflows</h2>
              <p className="muted tiny">Same head SHA saw both failure and success.</p>
            </div>
          </div>
          {props.flakiestWorkflows.length === 0 ? (
            <ChartEmpty message="No flaky workflow patterns detected." />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <caption className="sr-only">Flakiest workflows</caption>
                <thead>
                  <tr>
                    <th scope="col">Workflow</th>
                    <th scope="col">Runs</th>
                    <th scope="col">Fail rate</th>
                    <th scope="col">Flakes</th>
                  </tr>
                </thead>
                <tbody>
                  {props.flakiestWorkflows.map((row) => (
                    <tr key={row.name}>
                      <td>{row.name}</td>
                      <td>{row.runs}</td>
                      <td>{formatPercent(row.failRate)}</td>
                      <td>{row.flakeCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel analytics-span-2">
          <div className="panel-heading">
            <div>
              <h2>AI reviews and cost</h2>
              <p className="muted tiny">
                {props.metrics.aiReviews} reviews, {props.metrics.aiFindings} findings,{" "}
                {props.metrics.promptTokens + props.metrics.completionTokens} tokens.
              </p>
            </div>
          </div>
          {hasSeriesActivity(props.aiUsage) ? (
            <LazyChart
              option={aiUsageOption(props.aiUsage, theme)}
              height={300}
              ariaLabel="AI review usage and cost"
            />
          ) : (
            <ChartEmpty message="No AI review usage in this range." />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>AI verdicts</h2>
              <p className="muted tiny">Outcomes from completed AI review runs.</p>
            </div>
          </div>
          {props.aiVerdicts.length === 0 ? (
            <ChartEmpty message="No AI verdicts in this range." />
          ) : (
            <LazyChart
              option={namedCountPieOption(props.aiVerdicts, theme)}
              height={280}
              ariaLabel="AI review verdicts"
            />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>AI findings by severity</h2>
              <p className="muted tiny">Parsed from stored AI review findings.</p>
            </div>
          </div>
          {props.aiFindingSeverities.length === 0 ? (
            <ChartEmpty message="No AI findings in this range." />
          ) : (
            <LazyChart
              option={namedCountBarOption(props.aiFindingSeverities, theme, "Findings")}
              height={280}
              ariaLabel="AI findings by severity"
            />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel analytics-span-2">
          <div className="panel-heading">
            <div>
              <h2>Bug detection trend</h2>
              <p className="muted tiny">
                {props.metrics.bugsOpened} opened, {props.metrics.bugsResolved} resolved.
              </p>
            </div>
          </div>
          {hasSeriesActivity(props.bugTrend) ? (
            <LazyChart
              option={bugTrendOption(props.bugTrend, theme)}
              height={280}
              ariaLabel="Bug detection trend"
            />
          ) : (
            <ChartEmpty message="No bug detections in this range." />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>Bugs by severity</h2>
              <p className="muted tiny">Opened findings in the selected range.</p>
            </div>
          </div>
          {props.bugSeverities.length === 0 ? (
            <ChartEmpty message="No bug severity data yet." />
          ) : (
            <LazyChart
              option={namedCountPieOption(props.bugSeverities, theme)}
              height={260}
              ariaLabel="Bugs by severity"
            />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>Bugs by category</h2>
              <p className="muted tiny">Categories from verified bug findings.</p>
            </div>
          </div>
          {props.bugCategories.length === 0 ? (
            <ChartEmpty message="No bug category data yet." />
          ) : (
            <LazyChart
              option={namedCountBarOption(props.bugCategories, theme, "Bugs")}
              height={260}
              ariaLabel="Bugs by category"
            />
          )}
        </Panel>

        {props.scope === "org" ? (
          <Panel className="settings-panel gitzmo-panel analytics-span-2">
            <div className="panel-heading">
              <div>
                <h2>Repository comparison</h2>
                <p className="muted tiny">Merged PRs, commits, and AI reviews by repository.</p>
              </div>
            </div>
            {props.repoComparisons.length === 0 ? (
              <ChartEmpty message="Connect repositories to compare activity." />
            ) : (
              <LazyChart
                option={repoComparisonOption(props.repoComparisons, theme)}
                height={320}
                ariaLabel="Repository comparison"
              />
            )}
          </Panel>
        ) : null}

        <Panel className="settings-panel gitzmo-panel analytics-span-2">
          <div className="panel-heading">
            <div>
              <h2>Review bottleneck queue</h2>
              <p className="muted tiny">Open pull requests still waiting on a human review.</p>
            </div>
          </div>
          {props.bottleneckQueue.length === 0 ? (
            <ChartEmpty message="No pull requests are waiting on review." />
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
      </div>
    </div>
  );
}
