import { Panel } from "@gitzmo/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { DataTable } from "#/components/ui/data-table";
import { PersonCell } from "#/components/ui/table-cells";

export type OrgPersonItem = {
  login: string;
  reviews: number;
  prsAuthored: number;
  medianTurnaroundSeconds: number | null;
};

export type OrgPeoplePageProps = {
  orgSlug: string;
  people: OrgPersonItem[];
};

function formatTurnaround(seconds: number | null): string {
  if (seconds == null) return "-";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${minutes.toFixed(0)}m`;
  const hours = minutes / 60;
  if (hours < 48) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

export function OrgPeoplePage(props: OrgPeoplePageProps) {
  const columns = useMemo<ColumnDef<OrgPersonItem>[]>(
    () => [
      {
        accessorKey: "login",
        header: "Person",
        meta: { width: "34%" },
        cell: ({ row }) => <PersonCell login={row.original.login} />,
      },
      {
        accessorKey: "reviews",
        header: "Review load",
        meta: { align: "right", width: "18%" },
      },
      {
        accessorKey: "prsAuthored",
        header: "PRs authored",
        meta: { align: "right", width: "18%" },
      },
      {
        id: "turnaround",
        accessorFn: (row) => row.medianTurnaroundSeconds ?? Number.POSITIVE_INFINITY,
        header: "Median turnaround",
        meta: { align: "right", width: "30%" },
        cell: ({ row }) => formatTurnaround(row.original.medianTurnaroundSeconds),
      },
    ],
    [],
  );

  return (
    <div className="page page-stack">
      <AppPageHeader
        title="People"
        description="Reviewers and contributors across enabled repositories."
        breadcrumbs={[
          { label: "Overview", to: "/$org", params: { org: props.orgSlug } },
          { label: "People" },
        ]}
      />

      <Panel className="gitzmo-panel settings-panel">
        <DataTable
          columns={columns}
          data={props.people}
          caption="Workspace people"
          emptyIllustration="members"
          emptyMessage="No reviewers or contributors synced yet."
        />
      </Panel>
    </div>
  );
}
