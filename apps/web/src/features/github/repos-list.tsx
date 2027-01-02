import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowUpDown,
  BookMarked,
  FolderInput,
  LayoutGrid,
  List,
  MoreHorizontal,
  Search,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { EmptyState } from "#/components/illustrations";
import { Badge } from "#/components/ui/badge";
import { DataTable } from "#/components/ui/data-table";
import { SyncStatusBadge } from "#/components/ui/status-badge";
import { formatRelative } from "#/lib/format";
import { cn } from "#/lib/utils";
import { setReposView, uiStore } from "#/stores/ui";

export type RepoListItem = {
  id: string;
  fullName: string;
  name?: string | null;
  private: boolean;
  syncStatus: string;
  enabled: boolean;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
  lastSyncedAt?: Date | string | null;
  openPrCount?: number;
};

type SortKey = "updatedAt-desc" | "updatedAt-asc" | "name-asc" | "name-desc" | "prs-desc";

export function ReposViewToggle(props: { view?: "list" | "grid" }) {
  const storedView = useStore(uiStore, (state) => state.reposView);
  const view = props.view ?? storedView;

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

function RepoCardMenu(props: { orgSlug: string; repo: RepoListItem }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="repo-card-menu" ref={rootRef}>
      <button
        type="button"
        className="repo-card-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Actions for ${props.repo.fullName}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </button>
      {open ? (
        <div
          className="repo-card-menu-popover"
          id={menuId}
          role="menu"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Link
            role="menuitem"
            className="repo-card-menu-item"
            to="/$org/repos/$repoId"
            params={{ org: props.orgSlug, repoId: props.repo.id }}
            onClick={() => setOpen(false)}
          >
            Open repository
          </Link>
          <Link
            role="menuitem"
            className="repo-card-menu-item"
            to="/$org/settings/connections"
            params={{ org: props.orgSlug }}
            search={{}}
            onClick={() => setOpen(false)}
          >
            Connections
          </Link>
        </div>
      ) : null}
    </div>
  );
}

export function ReposList(props: {
  orgSlug: string;
  repos: RepoListItem[];
  headingActions?: ReactNode;
  /** Override stored view (useful for design previews). */
  forceView?: "list" | "grid";
  /** When set, repo cards/links navigate here instead of `/$org/repos/$repoId`. */
  previewRepoTo?: "/ui-gallery/repo";
}) {
  const storedView = useStore(uiStore, (state) => state.reposView);
  const view = props.forceView ?? storedView;
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("updatedAt-desc");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let items = props.repos;
    if (q) {
      items = items.filter((repo) => repo.fullName.toLowerCase().includes(q));
    }
    const next = [...items];
    next.sort((a, b) => {
      switch (sortBy) {
        case "name-asc":
          return a.fullName.localeCompare(b.fullName);
        case "name-desc":
          return b.fullName.localeCompare(a.fullName);
        case "prs-desc":
          return (b.openPrCount ?? 0) - (a.openPrCount ?? 0);
        case "updatedAt-asc": {
          const aTime = new Date(a.updatedAt ?? a.createdAt ?? 0).getTime();
          const bTime = new Date(b.updatedAt ?? b.createdAt ?? 0).getTime();
          return aTime - bTime;
        }
        default: {
          const aTime = new Date(a.updatedAt ?? a.createdAt ?? 0).getTime();
          const bTime = new Date(b.updatedAt ?? b.createdAt ?? 0).getTime();
          return bTime - aTime;
        }
      }
    });
    return next;
  }, [props.repos, query, sortBy]);

  const columns = useMemo<ColumnDef<RepoListItem>[]>(
    () => [
      {
        accessorKey: "fullName",
        id: "name",
        header: "Repository",
        cell: ({ row }) =>
          props.previewRepoTo ? (
            <Link to={props.previewRepoTo} search={{ collapsed: false }} className="table-link">
              {row.original.fullName}
            </Link>
          ) : (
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
        accessorKey: "openPrCount",
        header: "Open PRs",
        cell: ({ row }) => row.original.openPrCount ?? 0,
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
    [props.orgSlug, props.previewRepoTo],
  );

  return (
    <div className="repos-shell">
      <div className="repos-shell-inner">
        <div className="repos-shell-header">
          <div className="repos-shell-heading">
            <h2 className="repos-shell-title">
              <FolderInput size={22} aria-hidden="true" />
              Repositories
            </h2>
            <p className="repos-shell-subtitle">Create and manage your repositories</p>
          </div>
          <div className="button-row">{props.headingActions}</div>
        </div>

        <div className="repos-shell-body">
          <div className="repos-toolbar">
            <div className="repos-search">
              <label className="sr-only" htmlFor="repos-filter">
                Filter repositories
              </label>
              <input
                id="repos-filter"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder="Filter repositories..."
              />
              <Search className="repos-search-icon" size={16} aria-hidden="true" />
            </div>
            <div className="repos-toolbar-actions">
              <ReposViewToggle view={view} />
              <ArrowUpDown size={16} aria-hidden="true" className="muted" />
              <label className="sr-only" htmlFor="repos-sort">
                Sort repositories
              </label>
              <select
                id="repos-sort"
                className="repos-sort-select"
                value={sortBy}
                onChange={(event) => setSortBy(event.currentTarget.value as SortKey)}
              >
                <option value="updatedAt-desc">Newest first</option>
                <option value="updatedAt-asc">Oldest first</option>
                <option value="name-asc">Name A–Z</option>
                <option value="name-desc">Name Z–A</option>
                <option value="prs-desc">Most open PRs</option>
              </select>
            </div>
          </div>

          {filtered.length === 0 ? (
            props.repos.length === 0 ? (
              <EmptyState
                illustration="repos"
                title="No repositories yet"
                description="Connect GitHub to import repositories into this workspace."
                action={
                  <Link
                    to="/$org/settings/connections"
                    params={{ org: props.orgSlug }}
                    search={{}}
                    className="text-button"
                  >
                    Connect GitHub
                  </Link>
                }
                size="md"
              />
            ) : (
              <EmptyState
                illustration="search"
                title="No matching repositories"
                description="Try a different search or filter."
                size="md"
              />
            )
          ) : view === "grid" ? (
            <ul className="repo-grid">
              {filtered.map((repo) => {
                const shortName = repo.name || repo.fullName.split("/").pop() || repo.fullName;
                const openCount = repo.openPrCount ?? 0;
                return (
                  <li key={repo.id}>
                    <Link
                      {...(props.previewRepoTo
                        ? {
                            to: props.previewRepoTo,
                            search: { collapsed: false as const },
                          }
                        : {
                            to: "/$org/repos/$repoId" as const,
                            params: { org: props.orgSlug, repoId: repo.id },
                          })}
                      className="repo-card"
                    >
                      <div className="repo-card-top">
                        <div className="repo-card-main">
                          <div className="repo-card-title-row">
                            <BookMarked size={16} aria-hidden="true" />
                            <span className="repo-card-name">{shortName}</span>
                          </div>
                          <span className="repo-card-desc">
                            {repo.fullName}
                            {" · "}
                            {repo.private ? "Private" : "Public"}
                          </span>
                        </div>
                        <RepoCardMenu orgSlug={props.orgSlug} repo={repo} />
                      </div>
                      <div className="repo-card-footer">
                        <span title={formatRelative(repo.updatedAt ?? repo.createdAt)}>
                          Updated {formatRelative(repo.updatedAt ?? repo.createdAt)}
                        </span>
                        <span>
                          {openCount} open PR{openCount === 1 ? "" : "s"}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <DataTable
              columns={columns}
              data={filtered}
              caption="Organization repositories"
              emptyIllustration="repos"
              emptyMessage="No repositories yet."
            />
          )}
        </div>
      </div>
    </div>
  );
}
