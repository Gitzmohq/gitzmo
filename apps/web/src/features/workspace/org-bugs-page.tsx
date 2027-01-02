import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { type FormEvent, useMemo, useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { Badge } from "#/components/ui/badge";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import { TruncatedText } from "#/components/ui/table-cells";
import { LastBugScanLabel } from "#/features/bug-detection/bugs-page";
import { WorkspaceFilterSelect, WorkspacePagination } from "./workspace-filters-ui";

export type OrgBugItem = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  severity: string;
  status: string;
  language: string;
  verifier: string;
  confidence: number;
  filePath: string;
  repoId: string;
  repoFullName: string;
  createdAt: string;
};

export type OrgBugsPageProps = {
  orgSlug: string;
  items: OrgBugItem[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    openCritical: number;
    openHigh: number;
    confirmed: number;
    fixed: number;
    falsePositiveRate: number;
  };
  lastScanAt?: string | null;
  repoId?: string;
  severity?: string;
  status?: string;
  repoOptions: Array<{ id: string; fullName: string }>;
  onNavigate?: (next: {
    repoId?: string;
    severity?: string;
    status?: string;
    page?: number;
  }) => void;
};

function severityVariant(severity: string): "danger" | "warning" | "secondary" | "outline" {
  if (severity === "critical") return "danger";
  if (severity === "high") return "warning";
  if (severity === "medium") return "secondary";
  return "outline";
}

function applySearch(next: { repoId?: string; severity?: string; status?: string; page?: number }) {
  const url = new URL(window.location.href);
  const setOrDelete = (key: string, value: string | undefined) => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  };
  setOrDelete("repo", next.repoId);
  setOrDelete("severity", next.severity);
  setOrDelete("status", next.status);
  if (next.page && next.page > 1) url.searchParams.set("page", String(next.page));
  else url.searchParams.delete("page");
  window.location.assign(`${url.pathname}${url.search}`);
}

export function OrgBugsPage(props: OrgBugsPageProps) {
  const [draft, setDraft] = useState({
    repoId: props.repoId ?? "",
    severity: props.severity ?? "",
    status: props.status ?? "",
  });

  const columns = useMemo<ColumnDef<OrgBugItem>[]>(
    () => [
      {
        id: "title",
        accessorKey: "title",
        header: "Bug",
        meta: { truncate: true, width: "30%" },
        cell: ({ row }) => (
          <Link
            to="/$org/repos/$repoId/bugs"
            params={{ org: props.orgSlug, repoId: row.original.repoId }}
            className="table-link"
            title={row.original.title}
          >
            <TruncatedText className="pr-title">{row.original.title}</TruncatedText>
            <span className="muted tiny block">{row.original.slug}</span>
          </Link>
        ),
      },
      {
        accessorKey: "repoFullName",
        header: "Repository",
        meta: { truncate: true, width: "18%" },
        cell: ({ row }) => (
          <TruncatedText title={row.original.repoFullName}>
            {row.original.repoFullName}
          </TruncatedText>
        ),
      },
      {
        accessorKey: "severity",
        header: "Severity",
        meta: { width: "12%" },
        cell: ({ row }) => (
          <Badge variant={severityVariant(row.original.severity)}>{row.original.severity}</Badge>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        meta: { width: "14%" },
        cell: ({ row }) => (
          <Badge variant="outline">{row.original.status.replaceAll("_", " ")}</Badge>
        ),
      },
      {
        accessorKey: "language",
        header: "Lang",
        meta: { width: "10%" },
      },
      {
        id: "created",
        accessorFn: (row) => new Date(row.createdAt).getTime(),
        header: "Detected",
        meta: { align: "right", width: "16%" },
        cell: ({ row }) => <RelativeTime value={row.original.createdAt} />,
      },
    ],
    [props.orgSlug],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      repoId: draft.repoId || undefined,
      severity: draft.severity || undefined,
      status: draft.status || undefined,
      page: 1,
    };
    if (props.onNavigate) props.onNavigate(next);
    else applySearch(next);
  };

  const totalPages = Math.max(1, Math.ceil(props.total / props.pageSize));

  return (
    <div className="page page-stack">
      <AppPageHeader
        title="Bugs"
        description="Detected bugs across enabled repositories, sorted by severity."
        breadcrumbs={[
          { label: "Overview", to: "/$org", params: { org: props.orgSlug } },
          { label: "Bugs" },
        ]}
        actions={<LastBugScanLabel value={props.lastScanAt} prefix="Latest scan" />}
      />

      <div className="grid gap-3 md:grid-cols-4">
        <Panel className="gitzmo-panel">
          <p className="muted tiny">Open critical / high</p>
          <p className="text-2xl font-semibold">
            {props.stats.openCritical} / {props.stats.openHigh}
          </p>
        </Panel>
        <Panel className="gitzmo-panel">
          <p className="muted tiny">Confirmed</p>
          <p className="text-2xl font-semibold">{props.stats.confirmed}</p>
        </Panel>
        <Panel className="gitzmo-panel">
          <p className="muted tiny">Fixed</p>
          <p className="text-2xl font-semibold">{props.stats.fixed}</p>
        </Panel>
        <Panel className="gitzmo-panel">
          <p className="muted tiny">False positive rate</p>
          <p className="text-2xl font-semibold">{props.stats.falsePositiveRate}%</p>
        </Panel>
      </div>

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
              aria-label="Severity"
              value={draft.severity || "__all__"}
              onValueChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  severity: value === "__all__" ? "" : value,
                }))
              }
              options={[
                { value: "__all__", label: "Any severity" },
                { value: "critical", label: "Critical" },
                { value: "high", label: "High" },
                { value: "medium", label: "Medium" },
                { value: "low", label: "Low" },
              ]}
            />
            <WorkspaceFilterSelect
              aria-label="Status"
              value={draft.status || "__all__"}
              onValueChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  status: value === "__all__" ? "" : value,
                }))
              }
              options={[
                { value: "__all__", label: "Any status" },
                { value: "open", label: "Open" },
                { value: "confirmed", label: "Confirmed" },
                { value: "fixed", label: "Fixed" },
                { value: "false_positive", label: "False positive" },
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
          caption="Workspace bugs"
          emptyIllustration="bugs"
          emptyMessage="No bugs yet. Run a scan from a repository bugs page."
          footer={
            <WorkspacePagination
              page={props.page}
              totalPages={totalPages}
              total={props.total}
              onPrevious={() => {
                const next = {
                  repoId: props.repoId,
                  severity: props.severity,
                  status: props.status,
                  page: props.page - 1,
                };
                if (props.onNavigate) props.onNavigate(next);
                else applySearch(next);
              }}
              onNext={() => {
                const next = {
                  repoId: props.repoId,
                  severity: props.severity,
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
