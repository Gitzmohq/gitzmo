import { Panel } from "@gitzmo/ui";
import {
  ChevronRight,
  FolderOpen,
  GitBranch,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
} from "lucide-react";
import { lazy, Suspense, useMemo, useState, useTransition } from "react";
import { EmptyState } from "#/components/illustrations";
import { ExplainScopeControls } from "#/features/explain/explain-scope-controls";
import type { ExplanationView } from "#/lib/explain.functions";
import type { ColorBy, MapEdge, MapFileMetric } from "./dependency-flow";

const DependencyFlow = lazy(() =>
  import("./dependency-flow").then((mod) => ({ default: mod.DependencyFlow })),
);
const ArchitectureView = lazy(() =>
  import("./architecture-view").then((mod) => ({ default: mod.ArchitectureView })),
);

export type RepoMapSnapshot = {
  id: string;
  commitSha: string;
  status: string;
  healthGrade: string | null;
  healthScore: number | null;
  cycleCount: number;
  fileCount: number;
  dependencyCount: number;
  indexedAt: string | null;
} | null;

export type RepoMapPageProps = {
  orgSlug: string;
  orgId?: string;
  repoId: string;
  repoFullName: string;
  snapshot: RepoMapSnapshot;
  files: MapFileMetric[];
  edges: MapEdge[];
  architectureMermaid: string;
  notice?: string | null;
  canReindex: boolean;
  onReindex: () => void;
  reindexPending: boolean;
  reindexError?: string | null;
  initialView?: "dependencies" | "architecture";
  initialSelectedPath?: string | null;
  explainEnabled?: boolean;
  previewExplanation?: ExplanationView | null;
  previewTokenUsage?: { used: number; limit: number } | null;
};

function asAuthors(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object" && "login" in item) {
        return String((item as { login?: unknown }).login ?? "");
      }
      if (item && typeof item === "object" && "name" in item) {
        return String((item as { name?: unknown }).name ?? "");
      }
      return "";
    })
    .filter(Boolean);
}

function githubPermalink(fullName: string, commitSha: string, path: string) {
  return `https://github.com/${fullName}/blob/${commitSha}/${path}`;
}

function gradeTone(grade: string | null | undefined): string {
  const value = (grade ?? "").toUpperCase();
  if (value.startsWith("A")) return "good";
  if (value.startsWith("B")) return "ok";
  if (value.startsWith("C")) return "warn";
  if (value.startsWith("D") || value.startsWith("F")) return "bad";
  return "muted";
}

function pathCrumbs(path: string | null): string[] {
  if (!path) return [];
  return path.split("/").filter(Boolean);
}

export function RepoMapPage(props: RepoMapPageProps) {
  const [view, setView] = useState<"dependencies" | "architecture">(
    props.initialView ?? "dependencies",
  );
  const [colorBy, setColorBy] = useState<ColorBy>("folder");
  const [search, setSearch] = useState("");
  const [selectedPath, setSelectedPath] = useState<string | null>(
    props.initialSelectedPath ?? null,
  );
  const [showArchitectureExplain, setShowArchitectureExplain] = useState(false);
  const [pending] = useTransition();
  const explainEnabled = props.explainEnabled !== false;

  const selected = useMemo(
    () => props.files.find((file) => file.path === selectedPath) ?? null,
    [props.files, selectedPath],
  );

  const inbound = useMemo(() => {
    if (!selectedPath) return [];
    return props.edges.filter((edge) => edge.targetPath === selectedPath).map((e) => e.sourcePath);
  }, [props.edges, selectedPath]);

  const outbound = useMemo(() => {
    if (!selectedPath) return [];
    return props.edges.filter((edge) => edge.sourcePath === selectedPath).map((e) => e.targetPath);
  }, [props.edges, selectedPath]);

  const crumbs = pathCrumbs(selectedPath);
  const healthTone = gradeTone(props.snapshot?.healthGrade);

  return (
    <div className="page page-stack gz-map-page">
      <div className="gz-map-toolbar">
        <div className="gz-map-view-toggle" role="tablist" aria-label="Map views">
          <button
            type="button"
            role="tab"
            aria-selected={view === "dependencies"}
            className={view === "dependencies" ? "gz-map-tab is-active" : "gz-map-tab"}
            onClick={() => setView("dependencies")}
          >
            <GitBranch size={14} aria-hidden />
            Dependencies
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "architecture"}
            className={view === "architecture" ? "gz-map-tab is-active" : "gz-map-tab"}
            onClick={() => setView("architecture")}
          >
            <FolderOpen size={14} aria-hidden />
            Architecture
          </button>
        </div>

        <div className="gz-map-status">
          {props.snapshot ? (
            <>
              <span className={`gz-health-pill tone-${healthTone}`} title="Architectural health">
                <Shield size={13} aria-hidden />
                Grade {props.snapshot.healthGrade ?? "n/a"}
                {typeof props.snapshot.healthScore === "number"
                  ? ` · ${Math.round(props.snapshot.healthScore)}`
                  : ""}
              </span>
              <span className="gitzmo-badge" title={props.snapshot.commitSha}>
                {props.snapshot.commitSha.slice(0, 7)} · {props.snapshot.fileCount} files ·{" "}
                {props.snapshot.cycleCount} cycles
              </span>
              <span className="muted tiny">
                {props.snapshot.indexedAt
                  ? new Date(props.snapshot.indexedAt).toLocaleString()
                  : "not indexed"}
              </span>
            </>
          ) : (
            <span className="gitzmo-badge">Not indexed yet</span>
          )}
          {props.canReindex ? (
            <button
              type="button"
              className="sdk-button secondary"
              disabled={props.reindexPending || pending}
              onClick={props.onReindex}
            >
              <RefreshCw size={14} aria-hidden />
              {props.reindexPending ? "Indexing…" : "Re-index now"}
            </button>
          ) : null}
        </div>
      </div>

      {props.notice ? (
        <p className="status-warn" role="status">
          {props.notice}
        </p>
      ) : null}
      {props.reindexError ? (
        <p className="status-warn" role="alert">
          {props.reindexError}
        </p>
      ) : null}
      {props.reindexPending ? (
        <p className="muted" role="status">
          Indexing in progress. This page will refresh when the job finishes.
        </p>
      ) : null}

      {view === "dependencies" ? (
        <div className="gz-map-layout">
          <Panel title="Dependency map" className="gz-map-main">
            <div className="gz-map-controls">
              <fieldset className="gz-map-color-by">
                <legend className="gz-map-control-label">Color</legend>
                {(
                  [
                    ["folder", "Folder"],
                    ["churn", "Churn"],
                    ["complexity", "Complexity"],
                    ["ownership", "Ownership"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={colorBy === value ? "gz-map-chip is-active" : "gz-map-chip"}
                    onClick={() => setColorBy(value)}
                  >
                    {label}
                  </button>
                ))}
              </fieldset>
              <label className="gz-map-control gz-map-search">
                <span className="gz-map-control-label">
                  <Search size={12} aria-hidden /> Search
                </span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Filter paths"
                />
              </label>
            </div>

            {crumbs.length ? (
              <nav className="gz-map-crumbs" aria-label="Selection path">
                <button
                  type="button"
                  className="gz-map-crumb"
                  onClick={() => setSelectedPath(null)}
                >
                  repo
                </button>
                {crumbs.map((part, index) => {
                  const path = crumbs.slice(0, index + 1).join("/");
                  const isLast = index === crumbs.length - 1;
                  return (
                    <span key={path} className="gz-map-crumb-row">
                      <ChevronRight size={12} aria-hidden />
                      <button
                        type="button"
                        className={isLast ? "gz-map-crumb is-current" : "gz-map-crumb"}
                        onClick={() => setSelectedPath(path)}
                      >
                        {part}
                      </button>
                    </span>
                  );
                })}
              </nav>
            ) : null}

            <Suspense fallback={<p className="muted">Loading dependency graph…</p>}>
              <DependencyFlow
                files={props.files}
                edges={props.edges}
                colorBy={colorBy}
                search={search}
                selectedPath={selectedPath}
                onSelect={setSelectedPath}
              />
            </Suspense>
          </Panel>

          <aside className="gz-map-drawer" aria-label="Selection details">
            <Panel title={selected ? "Inspector" : "Details"}>
              {!selected ? (
                <div className="gz-map-empty-inspector">
                  <EmptyState
                    illustration="generic"
                    size="sm"
                    description="Select a folder or file to inspect metrics, contributors, and edges."
                  />
                  {props.snapshot ? (
                    <dl className="gz-map-metrics">
                      <div>
                        <dt>Files</dt>
                        <dd>{props.snapshot.fileCount}</dd>
                      </div>
                      <div>
                        <dt>Edges</dt>
                        <dd>{props.snapshot.dependencyCount}</dd>
                      </div>
                      <div>
                        <dt>Cycles</dt>
                        <dd>{props.snapshot.cycleCount}</dd>
                      </div>
                      <div>
                        <dt>Health</dt>
                        <dd>{props.snapshot.healthGrade ?? "n/a"}</dd>
                      </div>
                    </dl>
                  ) : null}
                </div>
              ) : (
                <div className="gz-map-detail-stack">
                  <div className="gz-map-inspector-head">
                    <p className="gz-map-inspector-path" title={selected.path}>
                      {selected.path}
                    </p>
                    <span className="gz-map-pill">
                      {selected.language ?? "file"} · fan {selected.fanIn}/{selected.fanOut}
                    </span>
                  </div>
                  <dl className="gz-map-metrics">
                    <div>
                      <dt>LOC</dt>
                      <dd>{selected.loc ?? "n/a"}</dd>
                    </div>
                    <div>
                      <dt>Complexity</dt>
                      <dd>{selected.cyclomaticComplexity ?? "n/a"}</dd>
                    </div>
                    <div>
                      <dt>90d commits</dt>
                      <dd>{selected.commits90d}</dd>
                    </div>
                    <div>
                      <dt>Authors</dt>
                      <dd>{selected.authorCount}</dd>
                    </div>
                  </dl>
                  <div>
                    <h4>Top contributors</h4>
                    <div className="gz-map-author-row">
                      {asAuthors(selected.topAuthorsJson)
                        .slice(0, 5)
                        .map((author) => (
                          <span key={author} className="gz-map-pill">
                            @{author}
                          </span>
                        ))}
                      {!asAuthors(selected.topAuthorsJson).length ? (
                        <span className="muted">n/a</span>
                      ) : null}
                    </div>
                  </div>
                  <div>
                    <h4>Inbound ({inbound.length})</h4>
                    <ul className="gz-map-edge-list">
                      {inbound.slice(0, 12).map((path) => (
                        <li key={path}>
                          <button type="button" onClick={() => setSelectedPath(path)}>
                            {path}
                          </button>
                        </li>
                      ))}
                      {!inbound.length ? <li className="muted">None</li> : null}
                    </ul>
                  </div>
                  <div>
                    <h4>Outbound ({outbound.length})</h4>
                    <ul className="gz-map-edge-list">
                      {outbound.slice(0, 12).map((path) => (
                        <li key={path}>
                          <button type="button" onClick={() => setSelectedPath(path)}>
                            {path}
                          </button>
                        </li>
                      ))}
                      {!outbound.length ? <li className="muted">None</li> : null}
                    </ul>
                  </div>
                  {props.snapshot ? (
                    <a
                      className="sdk-button secondary"
                      href={githubPermalink(
                        props.repoFullName,
                        props.snapshot.commitSha,
                        selected.path,
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open on GitHub
                    </a>
                  ) : null}
                  {explainEnabled ? (
                    <ExplainScopeControls
                      embedded
                      hideScopeLabel
                      enabled={explainEnabled}
                      orgId={props.orgId}
                      repoId={props.repoId}
                      scopeType={selected.path.includes(".") ? "file" : "folder"}
                      scopePath={selected.path}
                      scopeLabel={selected.path}
                      previewExplanation={props.previewExplanation}
                      previewTokenUsage={props.previewTokenUsage}
                    />
                  ) : null}
                </div>
              )}
              {!selected && explainEnabled ? (
                <div className="gz-explain-inline">
                  <ExplainScopeControls
                    embedded
                    enabled={explainEnabled}
                    orgId={props.orgId}
                    repoId={props.repoId}
                    scopeType="architecture"
                    scopePath=""
                    scopeLabel={`${props.repoFullName} architecture`}
                    previewExplanation={props.previewExplanation}
                    previewTokenUsage={props.previewTokenUsage}
                  />
                </div>
              ) : null}
            </Panel>
          </aside>
        </div>
      ) : (
        <Panel title="Architecture">
          <div className="gz-map-arch-toolbar">
            <p className="muted gz-map-arch-blurb">
              Deterministic Mermaid flowchart aggregated from verified module edges. Pan the canvas,
              zoom with Ctrl/Cmd + scroll, and click a node to inspect it.
            </p>
            {explainEnabled ? (
              <button
                type="button"
                className="sdk-button secondary"
                onClick={() => setShowArchitectureExplain((value) => !value)}
              >
                <Sparkles size={14} aria-hidden />
                Explain architecture
              </button>
            ) : null}
          </div>
          {showArchitectureExplain && explainEnabled ? (
            <ExplainScopeControls
              enabled={explainEnabled}
              orgId={props.orgId}
              repoId={props.repoId}
              scopeType="architecture"
              scopePath=""
              scopeLabel={`${props.repoFullName} architecture`}
              previewExplanation={props.previewExplanation}
              previewTokenUsage={props.previewTokenUsage}
            />
          ) : null}
          <Suspense fallback={<p className="muted">Loading architecture diagram…</p>}>
            <ArchitectureView
              mermaidSource={props.architectureMermaid}
              onNodeClick={(label) => {
                const match = props.files.find(
                  (file) =>
                    file.path === label ||
                    file.path.startsWith(`${label}/`) ||
                    file.directory === label,
                );
                if (match) {
                  setSelectedPath(match.path);
                  setView("dependencies");
                }
              }}
            />
          </Suspense>
        </Panel>
      )}
    </div>
  );
}
