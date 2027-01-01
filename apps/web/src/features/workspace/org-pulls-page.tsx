import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { GitPullRequest } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import { ChecksBadge, PrStateBadge } from "#/components/ui/status-badge";
import { toDate } from "#/lib/format";
import type { OrgPullFilter, OrgPullListItem } from "#/lib/workspace-filters";

export type OrgPullsPageProps = {
  orgSlug: string;
  items: OrgPullListItem[];
  total: number;
  page: number;
  pageSize: number;
  filter: OrgPullFilter;
  repoId?: string;
  state?: string;
  q?: string;
  repoOptions: Array<{ id: string; fullName: string }>;
  githubLogin?: string | null;
  onNavigate?: (next: {
    filter: OrgPullFilter;
    repoId?: string;
    state?: string;
    q?: string;
    page?: number;
  }) => void;
};

function applySearch(next: {
  filter: OrgPullFilter;
  repoId?: string;
  state?: string;
  q?: string;
  page?: number;
}) {
  const url = new URL(window.location.href);
  const setOrDelete = (key: string, value: string | undefined) => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  };
  setOrDelete("filter", next.filter === "all" ? undefined : next.filter);
  setOrDelete("repo", next.repoId);
  setOrDelete("state", next.state && next.state !== "all" ? next.state : undefined);
  setOrDelete("q", next.q);
  if (next.page && next.page > 1) url.searchParams.set("page", String(next.page));
  else url.searchParams.delete("page");
  window.location.assign(`${url.pathname}${url.search}`);
}

export function OrgPullsPage(props: OrgPullsPageProps) {
  const [draft, setDraft] = useState({
    filter: props.filter,
    repoId: props.repoId ?? "",
    state: props.state ?? "all",
    q: props.q ?? "",
  });

  const columns = useMemo<ColumnDef<OrgPullListItem>[]>(
    () => [
      {
        id: "title",
        accessorFn: (row) => `#${row.number} ${row.title}`,
        header: "Pull request",
        cell: ({ row }) => {
          const pr = row.original;
          return (
            <Link
              to="/$org/repos/$repoId/pulls/$pullNumber"
              params={{
                org: props.orgSlug,
                repoId: pr.repoId,
                pullNumber: String(pr.number),
              }}
              className="table-link"
            >
              <span className="pr-title-cell">
                <span className="pr-number">#{pr.number}</span>
                <span className="pr-title">{pr.title}</span>
              </span>
            </Link>
          );
        },
        size: 360,
      },
      {
        accessorKey: "repoFullName",
        header: "Repository",
        cell: ({ row }) => (
          <Link
            to="/$org/repos/$repoId"
            params={{ org: props.orgSlug, repoId: row.original.repoId }}
            className="table-link"
          >
            {row.original.repoFullName}
          </Link>
        ),
      },
      {
        accessorKey: "state",
        header: "State",
        cell: ({ row }) => <PrStateBadge state={row.original.state} />,
      },
      {
        accessorKey: "authorLogin",
        header: "Author",
        cell: ({ row }) => row.original.authorLogin ?? "-",
      },
      {
        accessorKey: "checksStatus",
        header: "Checks",
        cell: ({ row }) => <ChecksBadge status={row.original.checksStatus} />,
      },
      {
        id: "updated",
        accessorFn: (row) => toDate(row.githubUpdatedAt ?? row.updatedAt)?.getTime() ?? 0,
        header: "Updated",
        cell: ({ row }) => (
          <RelativeTime value={row.original.githubUpdatedAt ?? row.original.updatedAt} />
        ),
      },
    ],
    [props.orgSlug],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      filter: draft.filter,
      repoId: draft.repoId || undefined,
      state: draft.state === "all" ? undefined : draft.state,
      q: draft.q.trim() || undefined,
      page: 1,
    };
    if (props.onNavigate) props.onNavigate(next);
    else applySearch(next);
  };

  const totalPages = Math.max(1, Math.ceil(props.total / props.pageSize));

  return (
    <div className="page page-stack">
      <AppPageHeader
        title="Pull requests"
        description="Every pull request across enabled repositories in this workspace."
        breadcrumbs={[
          { label: "Overview", to: "/$org", params: { org: props.orgSlug } },
          { label: "Pull requests" },
        ]}
      />

      <Panel className="gitzmo-panel settings-panel">
        <form className="repos-toolbar" onSubmit={submit}>
          <div className="repos-search">
            <input
              className="sdk-input"
              type="search"
              placeholder="Search title, author, or repo"
              value={draft.q}
              onChange={(event) => setDraft((prev) => ({ ...prev, q: event.target.value }))}
              aria-label="Search pull requests"
            />
          </div>
          <div className="repos-toolbar-actions">
            <select
              className="sdk-input"
              value={draft.filter}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  filter: event.target.value as OrgPullFilter,
                }))
              }
              aria-label="Quick filter"
            >
              <option value="all">All</option>
              <option value="needs_review">Needs review</option>
              <option value="reviewed_by_gitzmo">Reviewed by Gitzmo</option>
              <option value="authored_by_me">Authored by me</option>
              <option value="mentioning_me">Mentioning me</option>
            </select>
            <select
              className="sdk-input"
              value={draft.repoId}
              onChange={(event) => setDraft((prev) => ({ ...prev, repoId: event.target.value }))}
              aria-label="Repository"
            >
              <option value="">All repositories</option>
              {props.repoOptions.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.fullName}
                </option>
              ))}
            </select>
            <select
              className="sdk-input"
              value={draft.state}
              onChange={(event) => setDraft((prev) => ({ ...prev, state: event.target.value }))}
              aria-label="State"
            >
              <option value="all">Any state</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="merged">Merged</option>
            </select>
            <button type="submit" className="sdk-button">
              Apply
            </button>
          </div>
        </form>

        {!props.githubLogin &&
        (draft.filter === "authored_by_me" || draft.filter === "mentioning_me") ? (
          <p className="muted tiny" role="status">
            Connect a GitHub login on your account to use "authored by me" and "mentioning me".
          </p>
        ) : null}

        <DataTable
          columns={columns}
          data={props.items}
          caption="Workspace pull requests"
          emptyMessage="No pull requests match these filters."
        />

        <div className="button-row" style={{ marginTop: "1rem" }}>
          <p className="muted tiny">
            <GitPullRequest size={14} aria-hidden="true" /> {props.total} result
            {props.total === 1 ? "" : "s"} · page {props.page} of {totalPages}
          </p>
          <div className="button-row">
            <button
              type="button"
              className="sdk-button"
              disabled={props.page <= 1}
              onClick={() => {
                const next = {
                  filter: props.filter,
                  repoId: props.repoId,
                  state: props.state,
                  q: props.q,
                  page: props.page - 1,
                };
                if (props.onNavigate) props.onNavigate(next);
                else applySearch(next);
              }}
            >
              Previous
            </button>
            <button
              type="button"
              className="sdk-button"
              disabled={props.page >= totalPages}
              onClick={() => {
                const next = {
                  filter: props.filter,
                  repoId: props.repoId,
                  state: props.state,
                  q: props.q,
                  page: props.page + 1,
                };
                if (props.onNavigate) props.onNavigate(next);
                else applySearch(next);
              }}
            >
              Next
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
