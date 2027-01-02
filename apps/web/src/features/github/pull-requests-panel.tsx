import { Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { ExternalLink } from "lucide-react";
import { useMemo } from "react";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import { ChecksBadge, PrStateBadge } from "#/components/ui/status-badge";
import { PersonCell, TruncatedText } from "#/components/ui/table-cells";
import { toDate } from "#/lib/format";

type PullRequest = {
  id: string;
  number: number;
  title: string;
  state: string;
  authorLogin: string | null;
  checksStatus: string;
  htmlUrl: string | null;
  githubUpdatedAt: Date | string | null;
  updatedAt: Date | string;
};

export function PullRequestsPanel(props: {
  orgSlug?: string;
  repoId?: string;
  repoName: string;
  pullRequests: PullRequest[];
  loading?: boolean;
  error?: string | null;
}) {
  const columns = useMemo<ColumnDef<PullRequest>[]>(
    () => [
      {
        id: "title",
        accessorFn: (row) => `#${row.number} ${row.title}`,
        header: "PR",
        cell: ({ row }) => {
          const pr = row.original;
          const label = (
            <span className="pr-title-cell" title={`#${pr.number} ${pr.title}`}>
              <span className="pr-number">#{pr.number}</span>
              <TruncatedText className="pr-title" title={pr.title}>
                {pr.title}
              </TruncatedText>
              {pr.htmlUrl ? (
                <ExternalLink size={14} className="pr-external" aria-hidden="true" />
              ) : null}
            </span>
          );

          if (props.orgSlug && props.repoId) {
            return (
              <Link
                to="/$org/repos/$repoId/pulls/$pullNumber"
                params={{
                  org: props.orgSlug,
                  repoId: props.repoId,
                  pullNumber: String(pr.number),
                }}
                className="table-link"
              >
                {label}
              </Link>
            );
          }

          if (!pr.htmlUrl) return label;
          return (
            <a href={pr.htmlUrl} className="table-link" target="_blank" rel="noreferrer">
              {label}
            </a>
          );
        },
      },
      {
        accessorKey: "state",
        header: "State",
        cell: ({ row }) => <PrStateBadge state={row.original.state} />,
      },
      {
        accessorKey: "authorLogin",
        header: "Author",
        cell: ({ row }) => <PersonCell login={row.original.authorLogin} />,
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
        meta: { align: "right" },
        cell: ({ row }) => (
          <RelativeTime value={row.original.githubUpdatedAt ?? row.original.updatedAt} />
        ),
      },
    ],
    [props.orgSlug, props.repoId],
  );

  if (props.loading) {
    return (
      <Panel className="settings-panel gitzmo-panel">
        <p className="muted" role="status">
          Loading pull requests…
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
          <h2>Pull requests</h2>
          <p className="muted tiny">Recent PRs synced for {props.repoName}.</p>
        </div>
      </div>
      <DataTable
        columns={columns}
        data={props.pullRequests}
        caption={`Pull requests for ${props.repoName}`}
        emptyIllustration="pulls"
        emptyMessage="No pull requests synced yet."
      />
    </Panel>
  );
}
