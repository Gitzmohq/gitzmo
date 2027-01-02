import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import { ChecksBadge, PrStateBadge } from "#/components/ui/status-badge";
import { PersonCell, TruncatedText } from "#/components/ui/table-cells";
import { toDate } from "#/lib/format";
import type { OrgPullFilter, OrgPullListItem } from "#/lib/workspace-filters";
import { WorkspaceFilterSelect, WorkspacePagination } from "./workspace-filters-ui";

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
  /** Hide the workspace page chrome when embedded under a repository layout. */
  embedded?: boolean;
  /** Lock filters to a single repository and hide the repo picker. */
  fixedRepoId?: string;
  repoName?: string;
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
  const fixedRepoId = props.fixedRepoId;
  const [draft, setDraft] = useState({
    filter: props.filter,
    repoId: fixedRepoId ?? props.repoId ?? "",
    state: props.state ?? "all",
    q: props.q ?? "",
  });

  const columns = useMemo<ColumnDef<OrgPullListItem>[]>(() => {
    const base: ColumnDef<OrgPullListItem>[] = [
      {
        id: "title",
        accessorFn: (row) => `#${row.number} ${row.title}`,
        header: "Pull request",
        meta: { truncate: true, width: fixedRepoId ? "36%" : "30%" },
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
              title={`#${pr.number} ${pr.title}`}
            >
              <span className="pr-title-cell">
                <span className="pr-number">#{pr.number}</span>
                <TruncatedText className="pr-title" title={pr.title}>
                  {pr.title}
                </TruncatedText>
              </span>
            </Link>
          );
        },
      },
    ];
    if (!fixedRepoId) {
      base.push({
        accessorKey: "repoFullName",
        header: "Repository",
        meta: { truncate: true, width: "18%" },
        cell: ({ row }) => (
          <Link
            to="/$org/repos/$repoId"
            params={{ org: props.orgSlug, repoId: row.original.repoId }}
            className="table-link"
            title={row.original.repoFullName}
          >
            <TruncatedText>{row.original.repoFullName}</TruncatedText>
          </Link>
        ),
      });
    }
    base.push(
      {
        accessorKey: "state",
        header: "State",
        meta: { width: "10%" },
        cell: ({ row }) => <PrStateBadge state={row.original.state} />,
      },
      {
        accessorKey: "authorLogin",
        header: "Author",
        meta: { width: "16%" },
        cell: ({ row }) => <PersonCell login={row.original.authorLogin} />,
      },
      {
        accessorKey: "checksStatus",
        header: "Checks",
        meta: { width: "12%" },
        cell: ({ row }) => <ChecksBadge status={row.original.checksStatus} />,
      },
      {
        id: "updated",
        accessorFn: (row) => toDate(row.githubUpdatedAt ?? row.updatedAt)?.getTime() ?? 0,
        header: "Updated",
        meta: { align: "right", width: "14%" },
        cell: ({ row }) => (
          <RelativeTime value={row.original.githubUpdatedAt ?? row.original.updatedAt} />
        ),
      },
    );
    return base;
  }, [fixedRepoId, props.orgSlug]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      filter: draft.filter,
      repoId: fixedRepoId ?? (draft.repoId || undefined),
      state: draft.state === "all" ? undefined : draft.state,
      q: draft.q.trim() || undefined,
      page: 1,
    };
    if (props.onNavigate) props.onNavigate(next);
    else applySearch(next);
  };

  const totalPages = Math.max(1, Math.ceil(props.total / props.pageSize));
  const panel = (
    <Panel className="gitzmo-panel settings-panel">
      <form className="gz-workspace-filters" onSubmit={submit}>
        <div className="repos-search">
          <input
            type="search"
            placeholder={fixedRepoId ? "Search title or author" : "Search title, author, or repo"}
            value={draft.q}
            onChange={(event) => setDraft((prev) => ({ ...prev, q: event.target.value }))}
            aria-label="Search pull requests"
          />
          <Search className="repos-search-icon" size={16} aria-hidden="true" />
        </div>
        <div className="gz-workspace-filters-controls">
          <WorkspaceFilterSelect
            aria-label="Quick filter"
            value={draft.filter}
            onValueChange={(value) =>
              setDraft((prev) => ({ ...prev, filter: value as OrgPullFilter }))
            }
            options={[
              { value: "all", label: "All" },
              { value: "needs_review", label: "Needs review" },
              { value: "reviewed_by_gitzmo", label: "Reviewed by Gitzmo" },
              { value: "authored_by_me", label: "Authored by me" },
              { value: "mentioning_me", label: "Mentioning me" },
            ]}
          />
          {fixedRepoId ? null : (
            <WorkspaceFilterSelect
              aria-label="Repository"
              value={draft.repoId || "__all__"}
              onValueChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  repoId: value === "__all__" ? "" : value,
                }))
              }
              options={[
                { value: "__all__", label: "All repositories" },
                ...props.repoOptions.map((repo) => ({
                  value: repo.id,
                  label: repo.fullName,
                })),
              ]}
            />
          )}
          <WorkspaceFilterSelect
            aria-label="State"
            value={draft.state}
            onValueChange={(value) => setDraft((prev) => ({ ...prev, state: value }))}
            options={[
              { value: "all", label: "Any state" },
              { value: "open", label: "Open" },
              { value: "closed", label: "Closed" },
              { value: "merged", label: "Merged" },
            ]}
          />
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
        caption={fixedRepoId ? "Repository pull requests" : "Workspace pull requests"}
        emptyIllustration="search"
        emptyTitle="No matching pull requests"
        emptyMessage="No pull requests match these filters."
        footer={
          <WorkspacePagination
            page={props.page}
            totalPages={totalPages}
            total={props.total}
            onPrevious={() => {
              const next = {
                filter: props.filter,
                repoId: fixedRepoId ?? props.repoId,
                state: props.state,
                q: props.q,
                page: props.page - 1,
              };
              if (props.onNavigate) props.onNavigate(next);
              else applySearch(next);
            }}
            onNext={() => {
              const next = {
                filter: props.filter,
                repoId: fixedRepoId ?? props.repoId,
                state: props.state,
                q: props.q,
                page: props.page + 1,
              };
              if (props.onNavigate) props.onNavigate(next);
              else applySearch(next);
            }}
          />
        }
      />
    </Panel>
  );

  if (props.embedded) {
    return panel;
  }

  return (
    <div className="page page-stack">
      <AppPageHeader
        title="Pull requests"
        description={
          fixedRepoId
            ? `Pull requests in ${props.repoName ?? "this repository"}.`
            : "Every pull request across enabled repositories in this workspace."
        }
        breadcrumbs={
          fixedRepoId
            ? [
                { label: "Overview", to: "/$org", params: { org: props.orgSlug } },
                { label: "Repositories", to: "/$org/repos", params: { org: props.orgSlug } },
                {
                  label: props.repoName ?? "Repository",
                  to: "/$org/repos/$repoId",
                  params: { org: props.orgSlug, repoId: fixedRepoId },
                },
                { label: "Pull requests" },
              ]
            : [
                { label: "Overview", to: "/$org", params: { org: props.orgSlug } },
                { label: "Pull requests" },
              ]
        }
      />
      {panel}
    </div>
  );
}
