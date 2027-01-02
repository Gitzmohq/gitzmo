import { Panel } from "@gitzmo/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import { ReviewOutcomeBadge, ReviewStatusBadge } from "#/components/ui/status-badge";
import { toDate } from "#/lib/format";

type ReviewRun = {
  id: string;
  headSha: string;
  status: string;
  outcome: string | null;
  summary: string | null;
  findingCount: number;
  trigger: string;
  error: string | null;
  createdAt: Date | string;
  completedAt: Date | string | null;
};

export function ReviewHistoryPanel(props: {
  runs: ReviewRun[];
  loading?: boolean;
  error?: string | null;
}) {
  const columns = useMemo<ColumnDef<ReviewRun>[]>(
    () => [
      {
        id: "when",
        accessorFn: (row) => toDate(row.createdAt)?.getTime() ?? 0,
        header: "When",
        cell: ({ row }) => <RelativeTime value={row.original.createdAt} />,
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
        accessorKey: "findingCount",
        header: "Findings",
      },
      {
        accessorKey: "trigger",
        header: "Trigger",
        cell: ({ row }) => (
          <span className="author-cell">{row.original.trigger.replaceAll("_", " ")}</span>
        ),
      },
      {
        accessorKey: "headSha",
        header: "SHA",
        cell: ({ row }) => <code>{row.original.headSha.slice(0, 7)}</code>,
      },
    ],
    [],
  );

  if (props.loading) {
    return (
      <Panel className="settings-panel gitzmo-panel">
        <p className="muted" role="status">
          Loading review history…
        </p>
      </Panel>
    );
  }

  if (props.error) {
    return (
      <Panel className="settings-panel gitzmo-panel">
        <p className="status-warn" role="alert">
          {props.error}
        </p>
      </Panel>
    );
  }

  return (
    <Panel className="settings-panel gitzmo-panel">
      <div className="panel-heading">
        <div>
          <h2>AI review history</h2>
          <p className="muted tiny">Gitzmo review runs for this pull request.</p>
        </div>
      </div>
      <DataTable
        columns={columns}
        data={props.runs}
        caption="AI review runs"
        emptyIllustration="reviews"
        emptyMessage="No AI reviews yet."
      />
      {props.runs[0]?.summary ? (
        <div className="stack-form" style={{ marginTop: "1rem" }}>
          <h3>Latest summary</h3>
          <p className="muted">{props.runs[0].summary}</p>
          {props.runs[0].error ? (
            <p className="status-warn" role="alert">
              {props.runs[0].error}
            </p>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
