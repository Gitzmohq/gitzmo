import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { type FormEvent, useMemo, useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import { ReviewOutcomeBadge, ReviewStatusBadge } from "#/components/ui/status-badge";
import { formatDurationMs, formatTokenCost } from "#/lib/workspace-filters";

export type OrgReviewRunItem = {
  id: string;
  repoId: string;
  repoFullName: string;
  pullNumber: number;
  status: string;
  outcome: string | null;
  findingCount: number;
  trigger: string;
  error: string | null;
  skipReason: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  estimatedCostUsd: number | null;
  durationMs: number | null;
  createdAt: Date | string;
  isMissingAiKey: boolean;
};

export type OrgReviewsPageProps = {
  orgSlug: string;
  items: OrgReviewRunItem[];
  total: number;
  page: number;
  pageSize: number;
  missingAiKey: boolean;
  repoId?: string;
  status?: string;
  repoOptions: Array<{ id: string; fullName: string }>;
  onNavigate?: (next: { repoId?: string; status?: string; page?: number }) => void;
};

function applySearch(next: { repoId?: string; status?: string; page?: number }) {
  const url = new URL(window.location.href);
  const setOrDelete = (key: string, value: string | undefined) => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  };
  setOrDelete("repo", next.repoId);
  setOrDelete("status", next.status && next.status !== "all" ? next.status : undefined);
  if (next.page && next.page > 1) url.searchParams.set("page", String(next.page));
  else url.searchParams.delete("page");
  window.location.assign(`${url.pathname}${url.search}`);
}

export function OrgReviewsPage(props: OrgReviewsPageProps) {
  const [draft, setDraft] = useState({
    repoId: props.repoId ?? "",
    status: props.status ?? "all",
  });

  const columns = useMemo<ColumnDef<OrgReviewRunItem>[]>(
    () => [
      {
        id: "when",
        accessorFn: (row) => new Date(row.createdAt).getTime(),
        header: "When",
        cell: ({ row }) => <RelativeTime value={row.original.createdAt} />,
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
        id: "pr",
        accessorFn: (row) => row.pullNumber,
        header: "PR",
        cell: ({ row }) => (
          <Link
            to="/$org/repos/$repoId/pulls/$pullNumber"
            params={{
              org: props.orgSlug,
              repoId: row.original.repoId,
              pullNumber: String(row.original.pullNumber),
            }}
            className="table-link"
          >
            #{row.original.pullNumber}
          </Link>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <ReviewStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "outcome",
        header: "Outcome",
        cell: ({ row }) => <ReviewOutcomeBadge outcome={row.original.outcome} />,
      },
      {
        id: "duration",
        accessorFn: (row) => row.durationMs ?? 0,
        header: "Duration",
        cell: ({ row }) => formatDurationMs(row.original.durationMs),
      },
      {
        id: "usage",
        header: "Tokens / cost",
        cell: ({ row }) =>
          formatTokenCost({
            promptTokens: row.original.promptTokens,
            completionTokens: row.original.completionTokens,
            estimatedCostUsd: row.original.estimatedCostUsd,
          }),
      },
      {
        id: "detail",
        header: "Notes",
        cell: ({ row }) => {
          const run = row.original;
          if (run.isMissingAiKey) {
            return (
              <span className="status-warn">
                Missing AI key.{" "}
                <Link
                  to="/$org/settings/ai"
                  params={{ org: props.orgSlug }}
                  className="text-button"
                >
                  Open AI settings
                </Link>
              </span>
            );
          }
          if (run.error) {
            return (
              <span className="status-warn" title={run.error}>
                {run.error.length > 80 ? `${run.error.slice(0, 80)}…` : run.error}
              </span>
            );
          }
          return <span className="muted tiny">{run.trigger.replaceAll("_", " ")}</span>;
        },
      },
    ],
    [props.orgSlug],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      repoId: draft.repoId || undefined,
      status: draft.status === "all" ? undefined : draft.status,
      page: 1,
    };
    if (props.onNavigate) props.onNavigate(next);
    else applySearch(next);
  };

  const totalPages = Math.max(1, Math.ceil(props.total / props.pageSize));

  return (
    <div className="page page-stack">
      <AppPageHeader
        title="Reviews"
        description="AI review runs across enabled repositories, including failures and config skips."
        breadcrumbs={[
          { label: "Overview", to: "/$org", params: { org: props.orgSlug } },
          { label: "Reviews" },
        ]}
      />

      {props.missingAiKey ? (
        <Panel className="gitzmo-panel">
          <p className="status-warn" role="alert">
            Reviews are paused because this workspace has no verified AI key.{" "}
            <Link to="/$org/settings/ai" params={{ org: props.orgSlug }} className="text-button">
              Open AI settings
            </Link>
          </p>
        </Panel>
      ) : null}

      <Panel className="gitzmo-panel settings-panel">
        <form className="repos-toolbar" onSubmit={submit}>
          <div className="repos-toolbar-actions">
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
              value={draft.status}
              onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
              aria-label="Status"
            >
              <option value="all">Any status</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="skipped">Skipped</option>
              <option value="running">Running</option>
              <option value="queued">Queued</option>
            </select>
            <button type="submit" className="sdk-button">
              Apply
            </button>
          </div>
        </form>

        <DataTable
          columns={columns}
          data={props.items}
          caption="AI review runs"
          emptyMessage="No AI review runs yet."
        />

        <div className="button-row" style={{ marginTop: "1rem" }}>
          <p className="muted tiny">
            {props.total} result{props.total === 1 ? "" : "s"} · page {props.page} of {totalPages}
          </p>
          <div className="button-row">
            <button
              type="button"
              className="sdk-button"
              disabled={props.page <= 1}
              onClick={() => {
                const next = {
                  repoId: props.repoId,
                  status: props.status,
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
                  repoId: props.repoId,
                  status: props.status,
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
