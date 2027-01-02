import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import { EmptyState } from "#/components/illustrations";
import { aiUsageOption, ciTrendOption, throughputOption } from "./charts/analytics-chart-options";
import { LazyChart, useAnalyticsChartTheme } from "./charts/lazy-chart";

export type RepoOverviewAnalytics = {
  throughput: Array<{ date: string; opened: number; merged: number; closed: number }>;
  ciTrend: Array<{
    date: string;
    successes: number;
    failures: number;
    passRate: number | null;
    avgDurationSeconds: number | null;
  }>;
  aiUsage: Array<{ date: string; reviews: number; findings: number; costUsd: number }>;
  metrics: {
    prsOpened: number;
    prsMerged: number;
    commitsTotal: number;
    ciPassRate: number | null;
    aiReviews: number;
    aiFindings: number;
  };
};

function formatPercent(value: number | null): string {
  if (value == null || Number.isNaN(value)) return "n/a";
  return `${Math.round(value * 100)}%`;
}

function hasSeriesActivity(points: Array<Record<string, number | null | string>>): boolean {
  return points.some((point) =>
    Object.entries(point).some(([key, value]) => {
      if (key === "date") return false;
      return typeof value === "number" && value > 0;
    }),
  );
}

function ChartEmpty({ message }: { message: string }) {
  return <EmptyState illustration="chart" size="sm" description={message} />;
}

export function RepoOverviewCharts(props: {
  orgSlug: string;
  repoId: string;
  repoName: string;
  data: RepoOverviewAnalytics | null;
  error?: string | null;
}) {
  const theme = useAnalyticsChartTheme();
  const analyticsHref = {
    to: "/$org/repos/$repoId/analytics" as const,
    params: { org: props.orgSlug, repoId: props.repoId },
  };

  if (!props.data) {
    return (
      <Panel className="settings-panel gitzmo-panel repo-overview-charts">
        <div className="panel-heading">
          <div>
            <h2>Repository activity</h2>
            <p className="muted tiny">Throughput, CI, and AI review signals for this repository.</p>
          </div>
        </div>
        <EmptyState
          illustration={props.error ? "error" : "chart"}
          size="sm"
          description={props.error || "Analytics data is not available yet."}
          role={props.error ? "alert" : "status"}
        />
      </Panel>
    );
  }

  const { throughput, ciTrend, aiUsage, metrics } = props.data;
  const showAi = hasSeriesActivity(aiUsage) || metrics.aiReviews > 0 || metrics.aiFindings > 0;

  return (
    <section className="repo-overview-charts" aria-label="Repository activity charts">
      <ul className="gz-stat-row gz-stat-row-4 analytics-summary-stats">
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">PRs opened</p>
            <p className="gz-stat-value gz-stat-value-sm">{metrics.prsOpened}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">PRs merged</p>
            <p className="gz-stat-value gz-stat-value-sm">{metrics.prsMerged}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Commits</p>
            <p className="gz-stat-value gz-stat-value-sm">{metrics.commitsTotal}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">CI pass rate</p>
            <p className="gz-stat-value gz-stat-value-sm">{formatPercent(metrics.ciPassRate)}</p>
          </Panel>
        </li>
      </ul>

      <div className="analytics-grid repo-overview-charts-grid">
        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>PR throughput</h2>
              <p className="muted tiny">
                Opened, merged, and closed pull requests over the last 30 days.
              </p>
            </div>
            <Link {...analyticsHref} className="text-button">
              Full analytics
            </Link>
          </div>
          {hasSeriesActivity(throughput) ? (
            <LazyChart
              option={throughputOption(throughput, theme)}
              height={260}
              ariaLabel={`Pull request throughput for ${props.repoName}`}
            />
          ) : (
            <ChartEmpty message="No pull request throughput in this range yet." />
          )}
        </Panel>

        <Panel className="settings-panel gitzmo-panel">
          <div className="panel-heading">
            <div>
              <h2>{showAi ? "AI review findings" : "CI pass rate"}</h2>
              <p className="muted tiny">
                {showAi
                  ? "Reviews, findings, and estimated cost from AI pull request reviews."
                  : "CI successes, failures, and pass rate over the last 30 days."}
              </p>
            </div>
          </div>
          {showAi ? (
            hasSeriesActivity(aiUsage) ? (
              <LazyChart
                option={aiUsageOption(aiUsage, theme)}
                height={260}
                ariaLabel={`AI review findings for ${props.repoName}`}
              />
            ) : (
              <ChartEmpty message="No AI review findings in this range yet." />
            )
          ) : hasSeriesActivity(ciTrend) ? (
            <LazyChart
              option={ciTrendOption(ciTrend, theme)}
              height={260}
              ariaLabel={`CI pass rate for ${props.repoName}`}
            />
          ) : (
            <ChartEmpty message="No CI runs in this range yet." />
          )}
        </Panel>
      </div>
    </section>
  );
}

export function mockRepoOverviewAnalytics(): RepoOverviewAnalytics {
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (13 - index));
    return date.toISOString().slice(0, 10);
  });

  return {
    throughput: days.map((date, index) => ({
      date,
      opened: 1 + ((index * 3) % 4),
      merged: index % 3 === 0 ? 0 : 1 + (index % 3),
      closed: index % 5 === 0 ? 1 : 0,
    })),
    ciTrend: days.map((date, index) => {
      const successes = 2 + (index % 4);
      const failures = index % 4 === 0 ? 1 : 0;
      const total = successes + failures;
      return {
        date,
        successes,
        failures,
        passRate: total > 0 ? successes / total : null,
        avgDurationSeconds: 90 + index * 4,
      };
    }),
    aiUsage: days.map((date, index) => ({
      date,
      reviews: index % 2,
      findings: index % 3,
      costUsd: Number(((index % 4) * 0.04).toFixed(2)),
    })),
    metrics: {
      prsOpened: 18,
      prsMerged: 12,
      commitsTotal: 47,
      ciPassRate: 0.86,
      aiReviews: 7,
      aiFindings: 14,
    },
  };
}
