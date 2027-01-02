import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { type FormEvent, useMemo, useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import { ReviewOutcomeBadge, ReviewStatusBadge } from "#/components/ui/status-badge";
import { TruncatedText } from "#/components/ui/table-cells";
import { formatDurationMs, formatTokenCost } from "#/lib/workspace-filters";
import { WorkspaceFilterSelect, WorkspacePagination } from "./workspace-filters-ui";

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
        meta: { width: "11%" },
        cell: ({ row }) => <RelativeTime value={row.original.createdAt} />,
      },
      {
        accessorKey: "repoFullName",
        header: "Repository",
        meta: { truncate: true, width: "14%" },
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
      },
      {
        id: "pr",
        accessorFn: (row) => row.pullNumber,
        header: "PR",
        meta: { align: "right", width: "6%" },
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
        meta: { width: "10%" },
        cell: ({ row }) => <ReviewStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "outcome",
        header: "Outcome",
        meta: { width: "10%" },
        cell: ({ row }) => <ReviewOutcomeBadge outcome={row.original.outcome} />,
      },
      {
        id: "duration",
        accessorFn: (row) => row.durationMs ?? 0,
        header: "Duration",
        meta: { align: "right", width: "9%" },
        cell: ({ row }) => formatDurationMs(row.original.durationMs),
      },
      {
        id: "usage",
        header: "Tokens / cost",
        meta: { align: "right", width: "12%" },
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
        meta: { width: "28%" },
        cell: ({ row }) => {
          const run = row.original;
          if (run.isMissingAiKey) {
            return (
              <span className="gz-table-note status-warn" title="Missing AI key">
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
              <TruncatedText className="gz-table-note status-warn" title={run.error}>
                {run.error}
              </TruncatedText>
            );
          }
          return (
            <span className="gz-table-note muted tiny">{run.trigger.replaceAll("_", " ")}</span>
          );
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
        <form className="gz-workspace-filters" onSubmit={submit}>
          <div className="gz-workspace-filters-controls">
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
            <WorkspaceFilterSelect
              aria-label="Status"
              value={draft.status}
              onValueChange={(value) => setDraft((prev) => ({ ...prev, status: value }))}
              options={[
                { value: "all", label: "Any status" },
                { value: "completed", label: "Completed" },
                { value: "failed", label: "Failed" },
                { value: "skipped", label: "Skipped" },
                { value: "running", label: "Running" },
                { value: "queued", label: "Queued" },
              ]}
            />
            <button type="submit" className="sdk-button">
              Apply
            </button>
          </div>
        </form>

        <DataTable
          columns={columns}
          data={props.items}
          caption="AI review runs"
          emptyIllustration="reviews"
          emptyMessage="No AI review runs yet."
          footer={
            <WorkspacePagination
              page={props.page}
              totalPages={totalPages}
              total={props.total}
              onPrevious={() => {
                const next = {
                  repoId: props.repoId,
                  status: props.status,
                  page: props.page - 1,
                };
                if (props.onNavigate) props.onNavigate(next);
                else applySearch(next);
              }}
              onNext={() => {
                const next = {
                  repoId: props.repoId,
                  status: props.status,
                  page: props.page + 1,
                };
                if (props.onNavigate) props.onNavigate(next);
                else applySearch(next);
              }}
            />
          }
        />
      </Panel>
    </div>
  );
}
