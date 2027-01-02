import { toCsv, toMarkdown } from "@gitzmo/timeline/export";
import type { TimelineGroup, TimelineGroupBy, TimelineSummary } from "@gitzmo/timeline/query";
import { Panel } from "@gitzmo/ui";
import { Download, GitMerge } from "lucide-react";
import { type FormEvent, useState } from "react";
import { EmptyState } from "#/components/illustrations";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { Badge } from "#/components/ui/badge";
import { RelativeTime } from "#/components/ui/relative-time";

export type TimelineRepoOption = {
  id: string;
  fullName: string;
};

export type TimelinePageFilters = {
  authorLogin?: string;
  repoId?: string;
  label?: string;
  from?: string;
  to?: string;
  groupBy: TimelineGroupBy;
};

export type TimelinePageProps = {
  orgSlug: string;
  orgName: string;
  orgId: string;
  groups: TimelineGroup[];
  summary: TimelineSummary;
  filters: TimelinePageFilters;
  authorOptions: string[];
  repoOptions: TimelineRepoOption[];
  labelOptions?: string[];
  currentUserGithubLogin?: string | null;
  onFilterChange?: (next: TimelinePageFilters) => void;
  onExportMarkdown?: () => void;
  onExportCsv?: () => void;
};

function downloadText(filename: string, contents: string, mime: string) {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function applySearchParams(next: TimelinePageFilters) {
  const url = new URL(window.location.href);
  const setOrDelete = (key: string, value: string | undefined) => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  };
  // `__all__` keeps "All authors" from falling back to the signed-in GitHub login.
  if (next.authorLogin) url.searchParams.set("author", next.authorLogin);
  else url.searchParams.set("author", "__all__");
  setOrDelete("repo", next.repoId);
  setOrDelete("label", next.label);
  setOrDelete("from", next.from);
  setOrDelete("to", next.to);
  url.searchParams.set("groupBy", next.groupBy);
  window.location.assign(`${url.pathname}${url.search}`);
}

function emptyToUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function TimelinePage(props: TimelinePageProps) {
  const [draft, setDraft] = useState<TimelinePageFilters>(props.filters);
  const labelOptions = props.labelOptions ?? [];

  const submitFilters = (next: TimelinePageFilters) => {
    setDraft(next);
    if (props.onFilterChange) {
      props.onFilterChange(next);
      return;
    }
    applySearchParams(next);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitFilters({
      authorLogin: emptyToUndefined(draft.authorLogin ?? ""),
      repoId: emptyToUndefined(draft.repoId ?? ""),
      label: emptyToUndefined(draft.label ?? ""),
      from: emptyToUndefined(draft.from ?? ""),
      to: emptyToUndefined(draft.to ?? ""),
      groupBy: draft.groupBy,
    });
  };

  const exportMarkdown = () => {
    if (props.onExportMarkdown) {
      props.onExportMarkdown();
      return;
    }
    downloadText(
      `${props.orgSlug}-timeline.md`,
      toMarkdown(props.groups, props.summary),
      "text/markdown;charset=utf-8",
    );
  };

  const exportCsv = () => {
    if (props.onExportCsv) {
      props.onExportCsv();
      return;
    }
    downloadText(`${props.orgSlug}-timeline.csv`, toCsv(props.groups), "text/csv;charset=utf-8");
  };

  return (
    <div className="page page-stack">
      <AppPageHeader
        title="Timeline"
        description={`Merged pull requests across ${props.orgName}.`}
        breadcrumbs={[
          { label: props.orgName, to: "/$org", params: { org: props.orgSlug } },
          { label: "Timeline" },
        ]}
        actions={
          <div className="button-row">
            <button type="button" className="sdk-button secondary" onClick={exportMarkdown}>
              <Download size={14} aria-hidden="true" />
              Markdown
            </button>
            <button type="button" className="sdk-button secondary" onClick={exportCsv}>
              <Download size={14} aria-hidden="true" />
              CSV
            </button>
          </div>
        }
      />

      <ul className="gz-stat-row">
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Merged</p>
            <p className="gz-stat-value">{props.summary.totalMerged}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Authors</p>
            <p className="gz-stat-value">{props.summary.uniqueAuthors}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Repositories</p>
            <p className="gz-stat-value">{props.summary.uniqueRepos}</p>
          </Panel>
        </li>
      </ul>

      <Panel className="settings-panel gitzmo-panel">
        <div className="panel-heading">
          <div>
            <h2>Filters</h2>
            <p className="muted tiny">
              Narrow merged pull requests by author, repo, label, or date.
            </p>
          </div>
          {props.currentUserGithubLogin ? (
            <button
              type="button"
              className="sdk-button secondary"
              onClick={() =>
                submitFilters({
                  ...props.filters,
                  authorLogin: props.currentUserGithubLogin ?? undefined,
                })
              }
            >
              My merges
            </button>
          ) : null}
        </div>
        <form className="timeline-filters" onSubmit={onSubmit}>
          <label className="field" htmlFor="timeline-author">
            <span>Author</span>
            <select
              id="timeline-author"
              value={draft.authorLogin ?? ""}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  authorLogin: event.currentTarget.value || undefined,
                }))
              }
            >
              <option value="">All authors</option>
              {props.authorOptions.map((login) => (
                <option key={login} value={login}>
                  {login}
                </option>
              ))}
            </select>
          </label>
          <label className="field" htmlFor="timeline-repo">
            <span>Repository</span>
            <select
              id="timeline-repo"
              value={draft.repoId ?? ""}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  repoId: event.currentTarget.value || undefined,
                }))
              }
            >
              <option value="">All repositories</option>
              {props.repoOptions.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.fullName}
                </option>
              ))}
            </select>
          </label>
          <label className="field" htmlFor="timeline-label">
            <span>Label</span>
            {labelOptions.length > 0 ? (
              <select
                id="timeline-label"
                value={draft.label ?? ""}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    label: event.currentTarget.value || undefined,
                  }))
                }
              >
                <option value="">All labels</option>
                {labelOptions.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="timeline-label"
                value={draft.label ?? ""}
                placeholder="Any label"
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    label: event.currentTarget.value || undefined,
                  }))
                }
              />
            )}
          </label>
          <label className="field" htmlFor="timeline-from">
            <span>From</span>
            <input
              id="timeline-from"
              type="date"
              value={draft.from ?? ""}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  from: event.currentTarget.value || undefined,
                }))
              }
            />
          </label>
          <label className="field" htmlFor="timeline-to">
            <span>To</span>
            <input
              id="timeline-to"
              type="date"
              value={draft.to ?? ""}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  to: event.currentTarget.value || undefined,
                }))
              }
            />
          </label>
          <label className="field" htmlFor="timeline-group">
            <span>Group by</span>
            <select
              id="timeline-group"
              value={draft.groupBy}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  groupBy: event.currentTarget.value as TimelineGroupBy,
                }))
              }
            >
              <option value="month">Month</option>
              <option value="week">Week</option>
              <option value="day">Day</option>
            </select>
          </label>
          <div className="timeline-filters-actions">
            <button type="submit" className="sdk-button">
              Apply filters
            </button>
          </div>
        </form>
      </Panel>

      {props.groups.length === 0 ? (
        <Panel className="settings-panel gitzmo-panel">
          <EmptyState
            illustration="search"
            title="No merged pull requests"
            description="No merged pull requests match these filters."
            size="md"
          />
        </Panel>
      ) : (
        props.groups.map((group) => (
          <Panel key={group.key} className="settings-panel gitzmo-panel">
            <div className="panel-heading">
              <div>
                <h2>{group.label}</h2>
                <p className="muted tiny">
                  {group.items.length} merged pull request{group.items.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <ul className="timeline-list">
              {group.items.map((item) => (
                <li key={item.id} className="timeline-item">
                  <GitMerge size={16} aria-hidden="true" className="timeline-item-icon" />
                  <div className="timeline-item-body">
                    <div className="timeline-item-title">
                      {item.htmlUrl ? (
                        <a
                          href={item.htmlUrl}
                          className="table-link"
                          target="_blank"
                          rel="noreferrer"
                        >
                          #{item.number} {item.title}
                        </a>
                      ) : (
                        <span>
                          #{item.number} {item.title}
                        </span>
                      )}
                    </div>
                    <p className="muted tiny">
                      {item.repoFullName}
                      {" · "}
                      {item.authorLogin || "unknown"}
                      {" · "}
                      <RelativeTime value={item.mergedAt} />
                    </p>
                    {item.labels.length > 0 ? (
                      <div className="timeline-labels">
                        {item.labels.map((label) => (
                          <Badge key={label} variant="outline">
                            {label}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        ))
      )}
    </div>
  );
}
