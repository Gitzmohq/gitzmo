import type { ColorBy, ModularityEdge, ModularityFileMetric, SizeBy } from "@gitzmo/modularity";
import { buildModularityGraph, COMMUNITY_COLORS, colorForKey } from "@gitzmo/modularity";
import { Panel } from "@gitzmo/ui";
import { Focus, GitBranch, Maximize2, RefreshCw, RotateCcw, Search, Shield } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { EmptyState } from "#/components/illustrations";
import { ExplainScopeControls } from "#/features/explain/explain-scope-controls";
import type { ExplanationView } from "#/lib/explain.functions";
import type { ModularitySnapshot } from "./preview-seed";

const ModularityGraphCanvas = lazy(() =>
  import("./modularity-graph").then((mod) => ({ default: mod.ModularityGraphCanvas })),
);

export type RepoModularityPageProps = {
  orgSlug: string;
  orgId?: string;
  repoId: string;
  repoFullName: string;
  snapshot: ModularitySnapshot | null;
  files: ModularityFileMetric[];
  edges: ModularityEdge[];
  notice?: string | null;
  canReindex: boolean;
  onReindex: () => void;
  reindexPending: boolean;
  reindexError?: string | null;
  initialSelectedPath?: string | null;
  explainEnabled?: boolean;
  previewExplanation?: ExplanationView | null;
  previewTokenUsage?: { used: number; limit: number } | null;
};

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

export function RepoModularityPage(props: RepoModularityPageProps) {
  const [colorBy, setColorBy] = useState<ColorBy>("community");
  const [sizeBy, setSizeBy] = useState<SizeBy>("loc");
  const [highlightCycles, setHighlightCycles] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedPath, setSelectedPath] = useState<string | null>(
    props.initialSelectedPath ?? null,
  );
  const [fitToken, setFitToken] = useState(0);
  const [resetToken, setResetToken] = useState(0);

  const model = useMemo(
    () => buildModularityGraph({ files: props.files, edges: props.edges, colorBy, sizeBy }),
    [props.files, props.edges, colorBy, sizeBy],
  );

  const selected = useMemo(
    () => model.nodes.find((node) => node.path === selectedPath) ?? null,
    [model.nodes, selectedPath],
  );

  const clusterMembers = useMemo(() => {
    if (!selected) return [];
    return model.nodes.filter((node) => node.community === selected.community).map((n) => n.path);
  }, [model.nodes, selected]);

  const inbound = useMemo(() => {
    if (!selectedPath) return [];
    return props.edges.filter((edge) => edge.targetPath === selectedPath).map((e) => e.sourcePath);
  }, [props.edges, selectedPath]);

  const outbound = useMemo(() => {
    if (!selectedPath) return [];
    return props.edges.filter((edge) => edge.sourcePath === selectedPath).map((e) => e.targetPath);
  }, [props.edges, selectedPath]);

  const healthTone = gradeTone(props.snapshot?.healthGrade);

  return (
    <div className="page page-stack gz-modularity-page">
      <div className="gz-map-toolbar">
        <div className="gz-map-status">
          <span className="gz-map-pill accent">
            <GitBranch size={13} aria-hidden />
            Modularity
          </span>
          {props.snapshot ? (
            <>
              <span className={`gz-health-pill tone-${healthTone}`}>
                <Shield size={13} aria-hidden />
                Grade {props.snapshot.healthGrade ?? "n/a"}
              </span>
              <span className="gitzmo-badge" title={props.snapshot.commitSha}>
                {props.snapshot.commitSha.slice(0, 7)} · {props.snapshot.fileCount} files ·{" "}
                {model.cycleNodeCount} in cycles
              </span>
            </>
          ) : (
            <span className="gitzmo-badge">Not indexed yet</span>
          )}
          {props.canReindex ? (
            <button
              type="button"
              className="sdk-button secondary"
              disabled={props.reindexPending}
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

      <div className="gz-map-layout">
        <Panel title="Modularity graph" className="gz-map-main">
          <div className="gz-map-controls">
            <fieldset className="gz-map-color-by">
              <legend className="gz-map-control-label">Color</legend>
              {(
                [
                  ["community", "Community"],
                  ["churn", "Churn"],
                  ["complexity", "Complexity"],
                  ["language", "Language"],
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
            <fieldset className="gz-map-color-by">
              <legend className="gz-map-control-label">Size</legend>
              {(
                [
                  ["loc", "LOC"],
                  ["fanIn", "Fan-in"],
                  ["complexity", "Complexity"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={sizeBy === value ? "gz-map-chip is-active" : "gz-map-chip"}
                  onClick={() => setSizeBy(value)}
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
                placeholder="Focus path or language"
              />
            </label>
          </div>

          <div className="gz-modularity-tools">
            <label className="gz-modularity-toggle">
              <input
                type="checkbox"
                checked={highlightCycles}
                onChange={(event) => setHighlightCycles(event.target.checked)}
              />
              Highlight circular dependencies
            </label>
            <div className="gz-map-overlay-tools">
              <button
                type="button"
                className="gz-map-tool-btn"
                onClick={() => setFitToken((value) => value + 1)}
              >
                <Maximize2 size={13} aria-hidden /> Fit
              </button>
              <button
                type="button"
                className="gz-map-tool-btn"
                onClick={() => setResetToken((value) => value + 1)}
              >
                <RotateCcw size={13} aria-hidden /> Reset
              </button>
              <button
                type="button"
                className="gz-map-tool-btn"
                onClick={() => {
                  if (selectedPath) setSearch(selectedPath.split("/").pop() ?? selectedPath);
                }}
                disabled={!selectedPath}
              >
                <Focus size={13} aria-hidden /> Focus
              </button>
            </div>
          </div>

          <div className="gz-modularity-stage">
            <Suspense fallback={<p className="muted">Loading modularity graph…</p>}>
              {props.files.length ? (
                <ModularityGraphCanvas
                  files={props.files}
                  edges={props.edges}
                  colorBy={colorBy}
                  sizeBy={sizeBy}
                  highlightCycles={highlightCycles}
                  search={search}
                  selectedPath={selectedPath}
                  onSelect={setSelectedPath}
                  fitToken={fitToken}
                  resetToken={resetToken}
                />
              ) : (
                <div className="gz-modularity-empty">
                  <EmptyState
                    illustration="indexing"
                    animate
                    size="sm"
                    description="No indexed modules yet. Run a code index to populate the graph."
                  />
                </div>
              )}
            </Suspense>
            <div className="gz-map-legend gz-modularity-legend">
              <div className="gz-map-legend-title">Legend</div>
              {colorBy === "community" ? (
                <ul className="gz-modularity-legend-list">
                  {model.communities.slice(0, 8).map((community) => (
                    <li key={community}>
                      <span
                        className="gz-modularity-swatch"
                        style={{
                          background:
                            COMMUNITY_COLORS[Math.abs(community) % COMMUNITY_COLORS.length],
                        }}
                      />
                      Community {community}
                    </li>
                  ))}
                </ul>
              ) : (
                <>
                  <div
                    className="gz-map-legend-scale"
                    data-mode={colorBy === "complexity" ? "complexity" : "default"}
                  />
                  <div className="gz-map-legend-labels">
                    <span>Low</span>
                    <span>High</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </Panel>

        <aside className="gz-map-drawer" aria-label="Module inspector">
          <Panel title={selected ? "Inspector" : "Details"}>
            {!selected ? (
              <div className="gz-map-empty-inspector">
                <EmptyState
                  illustration="generic"
                  size="sm"
                  description="Select a module to inspect metrics, cluster members, and edges."
                />
                <dl className="gz-map-metrics">
                  <div>
                    <dt>Modules</dt>
                    <dd>{model.nodes.length}</dd>
                  </div>
                  <div>
                    <dt>Communities</dt>
                    <dd>{model.communities.length}</dd>
                  </div>
                  <div>
                    <dt>Edges</dt>
                    <dd>{model.edges.length}</dd>
                  </div>
                  <div>
                    <dt>In cycles</dt>
                    <dd>{model.cycleNodeCount}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="gz-map-detail-stack">
                <div className="gz-map-inspector-head">
                  <p className="gz-map-inspector-path" title={selected.path}>
                    {selected.path}
                  </p>
                  <span
                    className="gz-map-pill"
                    style={{ borderColor: colorForKey(selected.colorKey) }}
                  >
                    community {selected.community}
                    {selected.inCycle ? " · cycle" : ""}
                  </span>
                </div>
                <dl className="gz-map-metrics">
                  <div>
                    <dt>LOC</dt>
                    <dd>{selected.loc}</dd>
                  </div>
                  <div>
                    <dt>Complexity</dt>
                    <dd>{selected.complexity}</dd>
                  </div>
                  <div>
                    <dt>Fan-in / out</dt>
                    <dd>
                      {selected.fanIn}/{selected.fanOut}
                    </dd>
                  </div>
                  <div>
                    <dt>90d churn</dt>
                    <dd>{selected.churn}</dd>
                  </div>
                </dl>
                <div>
                  <h4>Cluster members ({clusterMembers.length})</h4>
                  <ul className="gz-map-edge-list">
                    {clusterMembers.slice(0, 10).map((path) => (
                      <li key={path}>
                        <button type="button" onClick={() => setSelectedPath(path)}>
                          {path}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4>Inbound ({inbound.length})</h4>
                  <ul className="gz-map-edge-list">
                    {inbound.slice(0, 10).map((path) => (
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
                    {outbound.slice(0, 10).map((path) => (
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
                {(props.explainEnabled ?? true) ? (
                  <ExplainScopeControls
                    embedded
                    hideScopeLabel
                    enabled={props.explainEnabled ?? true}
                    orgId={props.orgId}
                    repoId={props.repoId}
                    scopeType="file"
                    scopePath={selected.path}
                    scopeLabel={selected.path}
                    previewExplanation={props.previewExplanation}
                    previewTokenUsage={props.previewTokenUsage}
                  />
                ) : null}
              </div>
            )}
            {!selected && (props.explainEnabled ?? true) ? (
              <ExplainScopeControls
                embedded
                enabled={props.explainEnabled ?? true}
                orgId={props.orgId}
                repoId={props.repoId}
                scopeType="architecture"
                scopePath=""
                scopeLabel={`${props.repoFullName} architecture`}
                previewExplanation={props.previewExplanation}
                previewTokenUsage={props.previewTokenUsage}
              />
            ) : null}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
