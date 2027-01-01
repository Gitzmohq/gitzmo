import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { type FormEvent, useMemo, useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { Badge } from "#/components/ui/badge";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import { LastBugScanLabel } from "#/features/bug-detection/bugs-page";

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
        accessorKey: "title",
        header: "Bug",
        cell: ({ row }) => (
          <Link
            to="/$org/repos/$repoId/bugs"
            params={{ org: props.orgSlug, repoId: row.original.repoId }}
            className="table-link"
          >
            <span className="pr-title">{row.original.title}</span>
            <span className="muted tiny block">{row.original.slug}</span>
          </Link>
        ),
        size: 320,
      },
      {
        accessorKey: "repoFullName",
        header: "Repository",
      },
      {
        accessorKey: "severity",
        header: "Severity",
        cell: ({ row }) => (
          <Badge variant={severityVariant(row.original.severity)}>{row.original.severity}</Badge>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <Badge variant="outline">{row.original.status}</Badge>,
      },
      {
        accessorKey: "language",
        header: "Lang",
      },
      {
        id: "created",
        accessorFn: (row) => new Date(row.createdAt).getTime(),
        header: "Detected",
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
              value={draft.severity}
              onChange={(event) => setDraft((prev) => ({ ...prev, severity: event.target.value }))}
              aria-label="Severity"
            >
              <option value="">Any severity</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <select
              className="sdk-input"
              value={draft.status}
              onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
              aria-label="Status"
            >
              <option value="">Any status</option>
              <option value="open">Open</option>
              <option value="confirmed">Confirmed</option>
              <option value="fixed">Fixed</option>
              <option value="false_positive">False positive</option>
            </select>
            <button type="submit" className="sdk-button">
              Apply
            </button>
          </div>
        </form>

        <DataTable
          columns={columns}
          data={props.items}
          caption="Workspace bugs"
          emptyMessage="No bugs yet. Run a scan from a repository bugs page."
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
                  severity: props.severity,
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
                  severity: props.severity,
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
