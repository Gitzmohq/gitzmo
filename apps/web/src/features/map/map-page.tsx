import { Panel } from "@gitzmo/ui";
import { lazy, Suspense, useMemo, useState, useTransition } from "react";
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
  repoId: string;
  repoFullName: string;
  snapshot: RepoMapSnapshot;
  files: MapFileMetric[];
  edges: MapEdge[];
  architectureMermaid: string;
  canReindex: boolean;
  onReindex: () => void;
  reindexPending: boolean;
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

export function RepoMapPage(props: RepoMapPageProps) {
  const [view, setView] = useState<"dependencies" | "architecture">("dependencies");
  const [colorBy, setColorBy] = useState<ColorBy>("folder");
  const [search, setSearch] = useState("");
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [pending] = useTransition();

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

  return (
    <div className="page page-stack gz-map-page">
      <div className="gz-map-toolbar">
        <div className="gz-map-view-toggle" role="tablist" aria-label="Map views">
          <button
            type="button"
            className={view === "dependencies" ? "sdk-button primary" : "sdk-button secondary"}
            onClick={() => setView("dependencies")}
          >
            Dependencies
          </button>
          <button
            type="button"
            className={view === "architecture" ? "sdk-button primary" : "sdk-button secondary"}
            onClick={() => setView("architecture")}
          >
            Architecture
          </button>
        </div>

        <div className="gz-map-status">
          {props.snapshot ? (
            <span className="gitzmo-badge" title={props.snapshot.commitSha}>
              {props.snapshot.commitSha.slice(0, 7)} · Grade {props.snapshot.healthGrade ?? "n/a"} ·{" "}
              {props.snapshot.indexedAt
                ? new Date(props.snapshot.indexedAt).toLocaleString()
                : "not indexed"}
            </span>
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
              {props.reindexPending ? "Queuing…" : "Re-index now"}
            </button>
          ) : null}
        </div>
      </div>

      {view === "dependencies" ? (
        <div className="gz-map-layout">
          <Panel title="Dependency map" className="gz-map-main">
            <div className="gz-map-controls">
              <label className="gz-map-control">
                <span>Color by</span>
                <select
                  value={colorBy}
                  onChange={(event) => setColorBy(event.target.value as ColorBy)}
                >
                  <option value="folder">Folder</option>
                  <option value="churn">Churn</option>
                  <option value="complexity">Complexity</option>
                  <option value="ownership">Ownership</option>
                </select>
              </label>
              <label className="gz-map-control gz-map-search">
                <span>Search</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Filter paths"
                />
              </label>
            </div>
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
            <Panel title={selected ? selected.path : "Details"}>
              {!selected ? (
                <p className="muted">Select a folder or file to inspect metrics and edges.</p>
              ) : (
                <div className="gz-map-detail-stack">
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
                      <dt>Fan-in / out</dt>
                      <dd>
                        {selected.fanIn} / {selected.fanOut}
                      </dd>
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
                    <p className="muted">
                      {asAuthors(selected.topAuthorsJson).slice(0, 5).join(", ") || "n/a"}
                    </p>
                  </div>
                  <div>
                    <h4>Inbound</h4>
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
                    <h4>Outbound</h4>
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
                </div>
              )}
            </Panel>
          </aside>
        </div>
      ) : (
        <Panel title="Architecture">
          <p className="muted">
            Deterministic Mermaid flowchart aggregated from verified module edges.
          </p>
          <Suspense fallback={<p className="muted">Loading architecture diagram…</p>}>
            <ArchitectureView mermaidSource={props.architectureMermaid} />
          </Suspense>
        </Panel>
      )}
    </div>
  );
}
