import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import type { ColumnDef } from "@tanstack/react-table";
import { LayoutGrid, List } from "lucide-react";
import { useMemo } from "react";
import { Badge } from "#/components/ui/badge";
import { DataTable } from "#/components/ui/data-table";
import { SyncStatusBadge } from "#/components/ui/status-badge";
import { cn } from "#/lib/utils";
import { setReposView, uiStore } from "#/stores/ui";

export type RepoListItem = {
  id: string;
  fullName: string;
  private: boolean;
  syncStatus: string;
  enabled: boolean;
};

export function ReposViewToggle() {
  const view = useStore(uiStore, (state) => state.reposView);

  return (
    <fieldset className="view-toggle">
      <legend className="sr-only">Repository layout</legend>
      <button
        type="button"
        className={cn("view-toggle-btn", view === "list" && "is-active")}
        aria-pressed={view === "list"}
        aria-label="List view"
        onClick={() => setReposView("list")}
      >
        <List size={16} aria-hidden="true" />
        <span>List</span>
      </button>
      <button
        type="button"
        className={cn("view-toggle-btn", view === "grid" && "is-active")}
        aria-pressed={view === "grid"}
        aria-label="Grid view"
        onClick={() => setReposView("grid")}
      >
        <LayoutGrid size={16} aria-hidden="true" />
        <span>Grid</span>
      </button>
    </fieldset>
  );
}

export function ReposList(props: { orgSlug: string; repos: RepoListItem[] }) {
  const view = useStore(uiStore, (state) => state.reposView);

  const columns = useMemo<ColumnDef<RepoListItem>[]>(
    () => [
      {
        accessorKey: "fullName",
        id: "name",
        header: "Repository",
        cell: ({ row }) => (
          <Link
            to="/$org/repos/$repoId"
            params={{ org: props.orgSlug, repoId: row.original.id }}
            className="table-link"
          >
            {row.original.fullName}
          </Link>
        ),
      },
      {
        accessorKey: "private",
        header: "Visibility",
        cell: ({ row }) => (
          <Badge variant="outline">{row.original.private ? "Private" : "Public"}</Badge>
        ),
      },
      {
        accessorKey: "syncStatus",
        header: "Sync",
        cell: ({ row }) => <SyncStatusBadge status={row.original.syncStatus} />,
      },
      {
        accessorKey: "enabled",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.enabled ? "success" : "secondary"}>
            {row.original.enabled ? "Enabled" : "Disabled"}
          </Badge>
        ),
      },
    ],
    [props.orgSlug],
  );

  if (props.repos.length === 0) {
    return (
      <p className="muted empty-state">
        No repositories yet.{" "}
        <Link
          to="/$org/settings/connections"
          params={{ org: props.orgSlug }}
          search={{}}
          className="text-button"
        >
          Connect GitHub
        </Link>{" "}
        to import them.
      </p>
    );
  }

  if (view === "grid") {
    return (
      <ul className="repo-grid">
        {props.repos.map((repo) => (
          <li key={repo.id}>
            <Link
              to="/$org/repos/$repoId"
              params={{ org: props.orgSlug, repoId: repo.id }}
              className="repo-card"
            >
              <span className="repo-card-name">{repo.fullName}</span>
              <span className="repo-card-meta">
                <Badge variant="outline">{repo.private ? "Private" : "Public"}</Badge>
                <SyncStatusBadge status={repo.syncStatus} />
                <Badge variant={repo.enabled ? "success" : "secondary"}>
                  {repo.enabled ? "Enabled" : "Disabled"}
                </Badge>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <DataTable
      columns={columns}
      data={props.repos}
      caption="Organization repositories"
      emptyMessage="No repositories yet."
    />
  );
}
