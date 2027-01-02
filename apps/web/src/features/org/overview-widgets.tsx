import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import { type ComponentType, useEffect, useState } from "react";
import { EmptyState } from "#/components/illustrations";
import { RelativeTime } from "#/components/ui/relative-time";
import { ChecksBadge, ReviewOutcomeBadge, ReviewStatusBadge } from "#/components/ui/status-badge";
import { overviewWidgets } from "#/generated/features";

export type OverviewSetupStatus = {
  hasInstallation: boolean;
  hasEnabledRepo: boolean;
  hasAiKey: boolean;
};

export type OverviewAttentionItem = {
  id: string;
  number: number;
  title: string;
  repoId: string;
  repoFullName: string;
  authorLogin: string | null;
  checksStatus: string;
  reason: "failing_ci" | "awaiting_review";
  age: string | Date | null;
};

export type OverviewAiReviewItem = {
  id: string;
  repoId: string;
  repoFullName: string;
  pullNumber: number;
  status: string;
  outcome: string | null;
  findingCount: number;
  createdAt: string | Date;
};

export type OverviewCiHealth = {
  passRate: number | null;
  passed: number;
  failing: number;
  sampleSize: number;
  failingRepos: Array<{
    repoId: string;
    repoFullName: string;
    failingCount: number;
    htmlUrl: string | null;
  }>;
  failingPrs: Array<{
    id: string;
    number: number;
    title: string;
    repoId: string;
    repoFullName: string;
  }>;
};

export function SetupChecklist(props: { orgSlug: string; setup: OverviewSetupStatus }) {
  const items = [
    {
      id: "install",
      done: props.setup.hasInstallation,
      label: "Connect the GitHub App",
      to: "/$org/settings/connections" as const,
      cta: "Connections",
    },
    {
      id: "repo",
      done: props.setup.hasEnabledRepo,
      label: "Enable at least one repository",
      to: "/$org/repos" as const,
      cta: "Repositories",
    },
    {
      id: "ai",
      done: props.setup.hasAiKey,
      label: "Add a BYOK AI provider key",
      to: "/$org/settings/ai" as const,
      cta: "AI settings",
    },
  ];
  const remaining = items.filter((item) => !item.done);
  const [open, setOpen] = useState(remaining.length > 0);

  useEffect(() => {
    if (remaining.length === 0) setOpen(false);
  }, [remaining.length]);

  if (remaining.length === 0 && !open) {
    return null;
  }

  return (
    <Panel className="settings-panel gitzmo-panel overview-widget overview-setup">
      <div className="panel-heading">
        <div>
          <h2>Setup checklist</h2>
          <p className="muted tiny">
            {remaining.length === 0
              ? "Workspace basics are configured."
              : `${remaining.length} step${remaining.length === 1 ? "" : "s"} left to finish setup.`}
          </p>
        </div>
        <button type="button" className="text-button" onClick={() => setOpen((value) => !value)}>
          {open ? "Hide" : "Show"}
        </button>
      </div>
      {open ? (
        <ul className="overview-checklist">
          {items.map((item) => (
            <li key={item.id} className={item.done ? "is-done" : undefined}>
              <span className="overview-check-mark" aria-hidden="true">
                {item.done ? "✓" : "○"}
              </span>
              <div className="overview-list-main">
                <p className="overview-list-title">{item.label}</p>
                {!item.done ? (
                  <Link
                    to={item.to}
                    params={{ org: props.orgSlug }}
                    search={item.to === "/$org/settings/connections" ? {} : undefined}
                    className="text-button"
                  >
                    Open {item.cta}
                  </Link>
                ) : (
                  <p className="muted tiny">Done</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

export function NeedsAttentionWidget(props: { orgSlug: string; items: OverviewAttentionItem[] }) {
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Needs attention</h2>
          <p className="muted tiny">Open PRs waiting on review or failing checks.</p>
        </div>
      </div>
      {props.items.length === 0 ? (
        <EmptyState
          illustration="attention"
          title="All clear"
          description="Nothing needs attention right now."
          size="md"
        />
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="sr-only">Pull requests that need attention</caption>
            <thead>
              <tr>
                <th scope="col">Pull request</th>
                <th scope="col">Repository</th>
                <th scope="col">Author</th>
                <th scope="col">Checks</th>
                <th scope="col">Age</th>
              </tr>
            </thead>
            <tbody>
              {props.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link
                      to="/$org/repos/$repoId/pulls/$pullNumber"
                      params={{
                        org: props.orgSlug,
                        repoId: item.repoId,
                        pullNumber: String(item.number),
                      }}
                    >
                      #{item.number} {item.title}
                    </Link>
                    <p className="muted tiny">
                      {item.reason === "failing_ci" ? "Failing CI" : "Awaiting review"}
                    </p>
                  </td>
                  <td>{item.repoFullName}</td>
                  <td>{item.authorLogin ?? "Unknown"}</td>
                  <td>
                    <ChecksBadge status={item.checksStatus} />
                  </td>
                  <td>
                    <RelativeTime value={item.age} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export function RecentAiReviewsWidget(props: { orgSlug: string; items: OverviewAiReviewItem[] }) {
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Recent AI reviews</h2>
          <p className="muted tiny">Latest Gitzmo review runs across the organization.</p>
        </div>
      </div>
      {props.items.length === 0 ? (
        <EmptyState illustration="reviews" size="sm" description="No AI reviews yet." />
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="sr-only">Recent AI review runs</caption>
            <thead>
              <tr>
                <th scope="col">Pull request</th>
                <th scope="col">Repository</th>
                <th scope="col">Status</th>
                <th scope="col">Findings</th>
                <th scope="col">When</th>
              </tr>
            </thead>
            <tbody>
              {props.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link
                      to="/$org/repos/$repoId/pulls/$pullNumber"
                      params={{
                        org: props.orgSlug,
                        repoId: item.repoId,
                        pullNumber: String(item.pullNumber),
                      }}
                    >
                      #{item.pullNumber}
                    </Link>
                  </td>
                  <td>{item.repoFullName}</td>
                  <td>
                    <div className="overview-inline-badges">
                      <ReviewStatusBadge status={item.status} />
                      <ReviewOutcomeBadge outcome={item.outcome} />
                    </div>
                  </td>
                  <td>{item.findingCount}</td>
                  <td>
                    <RelativeTime value={item.createdAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export function CiHealthWidget(props: { orgSlug: string; ciHealth: OverviewCiHealth }) {
  const { ciHealth } = props;
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>CI health</h2>
          <p className="muted tiny">Pass/fail summary from recent checks and workflow runs.</p>
        </div>
      </div>

      <ul className="gz-stat-row gz-stat-row-compact">
        <li>
          <div className="gz-stat">
            <p className="muted tiny">Pass rate</p>
            <p className="gz-stat-value gz-stat-value-sm">
              {ciHealth.passRate == null ? "n/a" : `${ciHealth.passRate}%`}
            </p>
          </div>
        </li>
        <li>
          <div className="gz-stat">
            <p className="muted tiny">Passing</p>
            <p className="gz-stat-value gz-stat-value-sm">{ciHealth.passed}</p>
          </div>
        </li>
        <li>
          <div className="gz-stat">
            <p className="muted tiny">Failing</p>
            <p className="gz-stat-value gz-stat-value-sm">{ciHealth.failing}</p>
          </div>
        </li>
      </ul>

      {ciHealth.failingPrs.length === 0 && ciHealth.failingRepos.length === 0 ? (
        <EmptyState
          illustration="chart"
          size="sm"
          description={
            ciHealth.sampleSize === 0
              ? "No recent CI activity yet."
              : "No failing checks in the recent window."
          }
        />
      ) : (
        <div className="overview-ci-columns">
          {ciHealth.failingPrs.length > 0 ? (
            <div>
              <h3 className="overview-subhead">Failing pull requests</h3>
              <ul className="overview-list">
                {ciHealth.failingPrs.map((item) => (
                  <li key={item.id}>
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
                    <p className="muted tiny">{item.repoFullName}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {ciHealth.failingRepos.length > 0 ? (
            <div>
              <h3 className="overview-subhead">Repos with failures</h3>
              <ul className="overview-list">
                {ciHealth.failingRepos.map((item) => (
                  <li key={item.repoId}>
                    <Link
                      to="/$org/repos/$repoId"
                      params={{ org: props.orgSlug, repoId: item.repoId }}
                      className="overview-list-title"
                    >
                      {item.repoFullName}
                    </Link>
                    <p className="muted tiny">{item.failingCount} failing</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

export function QuickLinksWidget(props: { orgSlug: string }) {
  return (
    <Panel className="settings-panel gitzmo-panel overview-widget">
      <div className="panel-heading">
        <div>
          <h2>Quick links</h2>
          <p className="muted tiny">Jump to common workspace actions.</p>
        </div>
      </div>
      <div className="button-row">
        <Link to="/$org/repos" params={{ org: props.orgSlug }} className="sdk-button secondary">
          Browse repositories
        </Link>
        <Link
          to="/$org/settings/connections"
          params={{ org: props.orgSlug }}
          search={{}}
          className="sdk-button secondary"
        >
          Manage connections
        </Link>
        <Link
          to="/$org/settings/members"
          params={{ org: props.orgSlug }}
          className="sdk-button secondary"
        >
          Invite members
        </Link>
        <Link
          to="/$org/settings/ai"
          params={{ org: props.orgSlug }}
          className="sdk-button secondary"
        >
          AI settings
        </Link>
      </div>
    </Panel>
  );
}

export function FeatureOverviewSlot(props: { widgetId: string; orgSlug: string; data: unknown }) {
  const def = overviewWidgets.find((widget) => widget.id === props.widgetId);
  const [Component, setComponent] = useState<ComponentType<{
    orgSlug: string;
    data: unknown;
  }> | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!def) return;
    void def.loadComponent().then((Loaded) => {
      if (!cancelled) setComponent(() => Loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [def]);

  if (!def) return null;
  if (!Component) {
    return (
      <Panel className="settings-panel gitzmo-panel overview-widget">
        <p className="muted" role="status">
          Loading {def.label}…
        </p>
      </Panel>
    );
  }
  return <Component orgSlug={props.orgSlug} data={props.data} />;
}
