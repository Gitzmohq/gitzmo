import { Panel } from "@gitzmo/ui";
import { EmptyState } from "#/components/illustrations";
import { LazyChart } from "#/features/analytics/charts/lazy-chart";
import {
  type ActivityPoint,
  type AuthorActivityRow,
  aiVerdictsOption,
  authorActivityOption,
  type CiTrendPoint,
  ciTrendOption,
  findingsSeverityOption,
  prActivityOption,
  type RepoActivityRow,
  type SeverityCount,
  topReposOption,
  type VerdictCount,
} from "./overview-charts";

function ChartEmpty(props: { message: string }) {
  return <EmptyState illustration="chart" size="sm" description={props.message} />;
}

export function PrActivityWidget(props: { points: ActivityPoint[] }) {
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>PR and review activity</h2>
          <p className="muted tiny">Opened PRs, merges, and AI review runs over recent days.</p>
        </div>
      </div>
      {props.points.some((point) => point.prsOpened || point.prsMerged || point.aiReviews) ? (
        <LazyChart
          option={prActivityOption(props.points)}
          height={220}
          ariaLabel="PR and review activity over time"
        />
      ) : (
        <ChartEmpty message="Activity appears once pull requests and AI reviews land." />
      )}
    </Panel>
  );
}

export function AiVerdictsWidget(props: { rows: VerdictCount[] }) {
  const total = props.rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>AI review verdicts</h2>
          <p className="muted tiny">Pass, fail, and neutral outcomes from completed runs.</p>
        </div>
      </div>
      {total > 0 ? (
        <LazyChart
          option={aiVerdictsOption(props.rows)}
          height={220}
          ariaLabel="AI review verdicts breakdown"
        />
      ) : (
        <ChartEmpty message="Verdict breakdown appears after AI reviews complete." />
      )}
    </Panel>
  );
}

export function CiTrendWidget(props: { points: CiTrendPoint[] }) {
  const hasData = props.points.some((point) => point.passed || point.failed || point.pending);
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>CI check health trend</h2>
          <p className="muted tiny">Pass, fail, and pending checks across recent days.</p>
        </div>
      </div>
      {hasData ? (
        <LazyChart
          option={ciTrendOption(props.points)}
          height={220}
          ariaLabel="CI check health trend"
        />
      ) : (
        <ChartEmpty message="CI trend appears once check runs are synced." />
      )}
    </Panel>
  );
}

export function TopReposWidget(props: { rows: RepoActivityRow[] }) {
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Top active repositories</h2>
          <p className="muted tiny">PRs, AI reviews, and findings by repository.</p>
        </div>
      </div>
      {props.rows.length > 0 ? (
        <LazyChart
          option={topReposOption(props.rows)}
          height={Math.max(200, props.rows.length * 36 + 72)}
          ariaLabel="Top active repositories"
        />
      ) : (
        <ChartEmpty message="Repository activity appears after syncing pull requests." />
      )}
    </Panel>
  );
}

export function FindingsSeverityWidget(props: { rows: SeverityCount[] }) {
  const total = props.rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Findings by severity</h2>
          <p className="muted tiny">High, medium, and low findings from AI reviews.</p>
        </div>
      </div>
      {total > 0 ? (
        <LazyChart
          option={findingsSeverityOption(props.rows)}
          height={220}
          ariaLabel="Findings by severity"
        />
      ) : (
        <ChartEmpty message="Severity breakdown appears when AI reviews report findings." />
      )}
    </Panel>
  );
}

export function AuthorActivityWidget(props: { rows: AuthorActivityRow[] }) {
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Contributor activity</h2>
          <p className="muted tiny">Authors and reviewers most active in the recent window.</p>
        </div>
      </div>
      {props.rows.length > 0 ? (
        <LazyChart
          option={authorActivityOption(props.rows)}
          height={220}
          ariaLabel="Contributor activity"
        />
      ) : (
        <ChartEmpty message="Contributor activity appears after pull requests and reviews sync." />
      )}
    </Panel>
  );
}
