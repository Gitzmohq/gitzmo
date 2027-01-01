import { FolderInput } from "lucide-react";

const REPO_CARD_KEYS = ["a", "b", "c", "d", "e", "f"] as const;
const TABLE_ROW_KEYS = ["r1", "r2", "r3", "r4", "r5", "r6"] as const;
const STAT_KEYS = ["installations", "repositories", "enabled", "open-prs"] as const;

function Bone({ className = "" }: { className?: string }) {
  return (
    <span className={["gz-skeleton", className].filter(Boolean).join(" ")} aria-hidden="true" />
  );
}

function ReposToolbarSkeleton() {
  return (
    <div className="repos-toolbar" aria-hidden="true">
      <div className="repos-search">
        <Bone className="gz-skeleton-block gz-skeleton-input" />
      </div>
      <div className="repos-toolbar-actions">
        <Bone className="gz-skeleton-block gz-skeleton-chip" />
        <Bone className="gz-skeleton-block gz-skeleton-chip" />
      </div>
    </div>
  );
}

function RepoCardSkeleton() {
  return (
    <li aria-hidden="true">
      <div className="repo-card repo-card-skeleton">
        <div className="repo-card-top">
          <div className="repo-card-main">
            <Bone className="gz-skeleton-line gz-skeleton-line-md" />
            <Bone className="gz-skeleton-line gz-skeleton-line-sm" />
          </div>
          <Bone className="gz-skeleton-icon" />
        </div>
        <div className="repo-card-footer">
          <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
          <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
        </div>
      </div>
    </li>
  );
}

/** Pending UI matching the repositories grid shell. */
export function ReposPageSkeleton() {
  return (
    <div className="page" aria-busy="true">
      <p className="sr-only" role="status">
        Loading repositories
      </p>
      <div className="repos-shell">
        <div className="repos-shell-inner">
          <div className="repos-shell-header">
            <div className="repos-shell-heading">
              <h2 className="repos-shell-title">
                <FolderInput size={22} aria-hidden="true" />
                Repositories
              </h2>
              <p className="repos-shell-subtitle">Create and manage your repositories</p>
            </div>
            <div className="button-row" aria-hidden="true">
              <Bone className="gz-skeleton-block gz-skeleton-button" />
            </div>
          </div>
          <div className="repos-shell-body">
            <ReposToolbarSkeleton />
            <ul className="repo-grid">
              {REPO_CARD_KEYS.map((key) => (
                <RepoCardSkeleton key={key} />
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function PageHeaderSkeleton({ title }: { title: string }) {
  return (
    <header className="gz-page-header">
      <div className="gz-breadcrumbs" aria-hidden="true">
        <Bone className="gz-skeleton-line gz-skeleton-line-sm" />
      </div>
      <div className="gz-page-header-row">
        <div className="gz-page-header-copy">
          <h1>{title}</h1>
          <span aria-hidden="true">
            <Bone className="gz-skeleton-line gz-skeleton-line-md" />
          </span>
        </div>
        <div className="gz-page-header-actions" aria-hidden="true">
          <Bone className="gz-skeleton-block gz-skeleton-button" />
        </div>
      </div>
    </header>
  );
}

function TableRowsSkeleton({ rows = TABLE_ROW_KEYS }: { rows?: readonly string[] }) {
  return (
    <div className="gz-data-table" aria-hidden="true">
      <div className="gz-table-wrap">
        <table className="gz-table">
          <thead className="gz-table-header">
            <tr className="gz-table-row">
              <th scope="col" className="gz-table-head">
                <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
              </th>
              <th scope="col" className="gz-table-head">
                <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
              </th>
              <th scope="col" className="gz-table-head">
                <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
              </th>
              <th scope="col" className="gz-table-head">
                <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
              </th>
              <th scope="col" className="gz-table-head">
                <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
              </th>
            </tr>
          </thead>
          <tbody className="gz-table-body">
            {rows.map((key) => (
              <tr key={key} className="gz-table-row">
                <td className="gz-table-cell">
                  <Bone className="gz-skeleton-line gz-skeleton-line-lg" />
                </td>
                <td className="gz-table-cell">
                  <Bone className="gz-skeleton-chip" />
                </td>
                <td className="gz-table-cell">
                  <Bone className="gz-skeleton-line gz-skeleton-line-sm" />
                </td>
                <td className="gz-table-cell">
                  <Bone className="gz-skeleton-chip" />
                </td>
                <td className="gz-table-cell">
                  <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Pending UI matching repo detail (header + PR table + settings card). */
export function RepoDetailSkeleton() {
  return (
    <div className="page page-stack" aria-busy="true">
      <p className="sr-only" role="status">
        Loading repository
      </p>
      <PageHeaderSkeleton title="Repository" />
      <section className="settings-panel gitzmo-panel">
        <div className="panel-heading">
          <div>
            <h2>Pull requests</h2>
            <p className="muted tiny">Loading recent pull requests…</p>
          </div>
        </div>
        <TableRowsSkeleton />
      </section>
      <section className="settings-panel gitzmo-panel" aria-hidden="true">
        <Bone className="gz-skeleton-line gz-skeleton-line-md" />
        <Bone className="gz-skeleton-line gz-skeleton-line-lg" />
        <Bone className="gz-skeleton-block gz-skeleton-card" />
        <Bone className="gz-skeleton-block gz-skeleton-card" />
      </section>
    </div>
  );
}

/** Compact settings-style pending card (connections / AI / overview). */
export function SettingsPageSkeleton({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="page" aria-busy="true">
      <p className="sr-only" role="status">
        {`Loading ${title}`}
      </p>
      <header className="gz-page-header">
        <div className="gz-page-header-row">
          <div className="gz-page-header-copy">
            <h1>{title}</h1>
            <p className="muted">{description}</p>
          </div>
        </div>
      </header>
      <section className="settings-panel" aria-hidden="true">
        <Bone className="gz-skeleton-line gz-skeleton-line-md" />
        <Bone className="gz-skeleton-block gz-skeleton-card" />
        <Bone className="gz-skeleton-block gz-skeleton-card" />
        <Bone className="gz-skeleton-line gz-skeleton-line-lg" />
      </section>
    </div>
  );
}

/** Overview dashboard pending state. */
export function OverviewSkeleton() {
  return (
    <div className="page" aria-busy="true">
      <p className="sr-only" role="status">
        Loading overview
      </p>
      <PageHeaderSkeleton title="Overview" />
      <ul className="gz-stat-row gz-stat-row-4" aria-hidden="true">
        {STAT_KEYS.map((key) => (
          <li key={key}>
            <div className="gz-stat settings-panel">
              <Bone className="gz-skeleton-line gz-skeleton-line-xs" />
              <Bone className="gz-skeleton-line gz-skeleton-line-md" />
            </div>
          </li>
        ))}
      </ul>
      <section className="settings-panel" aria-hidden="true">
        <Bone className="gz-skeleton-line gz-skeleton-line-sm" />
        <Bone className="gz-skeleton-block gz-skeleton-card" />
        <Bone className="gz-skeleton-block gz-skeleton-card" />
      </section>
    </div>
  );
}

/** Pull request detail pending state. */
export function PullDetailSkeleton() {
  return (
    <div className="page page-stack" aria-busy="true">
      <p className="sr-only" role="status">
        Loading pull request
      </p>
      <PageHeaderSkeleton title="Pull request" />
      <section className="settings-panel gitzmo-panel" aria-hidden="true">
        <Bone className="gz-skeleton-line gz-skeleton-line-lg" />
        <Bone className="gz-skeleton-block gz-skeleton-card" />
        <Bone className="gz-skeleton-block gz-skeleton-card" />
      </section>
    </div>
  );
}

/** Org-wide table pages (pulls, bugs, reviews, people). */
export function WorkspaceTableSkeleton({ title }: { title: string }) {
  return (
    <div className="page page-stack" aria-busy="true">
      <p className="sr-only" role="status">
        {`Loading ${title}`}
      </p>
      <PageHeaderSkeleton title={title} />
      <section className="settings-panel gitzmo-panel">
        <ReposToolbarSkeleton />
        <TableRowsSkeleton />
      </section>
    </div>
  );
}

/** Org-wide card grid (code health). */
export function WorkspaceCardsSkeleton() {
  return (
    <div className="page page-stack" aria-busy="true">
      <p className="sr-only" role="status">
        Loading code health
      </p>
      <PageHeaderSkeleton title="Code health" />
      <ul className="repo-grid" aria-hidden="true">
        {REPO_CARD_KEYS.map((key) => (
          <RepoCardSkeleton key={key} />
        ))}
      </ul>
    </div>
  );
}
