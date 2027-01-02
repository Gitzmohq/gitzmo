import {
  type CityFileMetric,
  type CitySnapshotMeta,
  type ColorBy,
  computeCityDeltas,
  type FootprintBy,
  type HeightBy,
  summarizeCityDeltas,
} from "@gitzmo/city";
import { Panel } from "@gitzmo/ui";
import { Building2, Camera, RefreshCw, RotateCcw, Shield } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { EmptyState } from "#/components/illustrations";
import { ExplainScopeControls } from "#/features/explain/explain-scope-controls";
import type { ExplanationView } from "#/lib/explain.functions";
import type { CityCameraPreset } from "./city-scene";

const CityScene = lazy(() => import("./city-scene").then((mod) => ({ default: mod.CityScene })));

export type RepoCityPageProps = {
  orgSlug: string;
  orgId?: string;
  repoId: string;
  repoFullName: string;
  snapshots: CitySnapshotMeta[];
  filesBySnapshot: Record<string, CityFileMetric[]>;
  notice?: string | null;
  canReindex: boolean;
  onReindex: () => void;
  reindexPending: boolean;
  reindexError?: string | null;
  initialSnapshotId?: string;
  initialSelectedPath?: string | null;
  explainEnabled?: boolean;
  previewExplanation?: ExplanationView | null;
  previewTokenUsage?: { used: number; limit: number } | null;
};

function githubPermalink(fullName: string, commitSha: string, path: string) {
  return `https://github.com/${fullName}/blob/${commitSha}/${path}`;
}

export function RepoCityPage(props: RepoCityPageProps) {
  const ordered = useMemo(
    () =>
      [...props.snapshots].sort((a, b) => {
        const aTime = a.indexedAt ? Date.parse(a.indexedAt) : 0;
        const bTime = b.indexedAt ? Date.parse(b.indexedAt) : 0;
        return aTime - bTime;
      }),
    [props.snapshots],
  );

  const initialIndex = Math.max(
    0,
    ordered.findIndex((snap) => snap.id === props.initialSnapshotId),
  );
  const [snapshotIndex, setSnapshotIndex] = useState(
    ordered.length ? (initialIndex >= 0 ? initialIndex : ordered.length - 1) : 0,
  );
  const [heightBy, setHeightBy] = useState<HeightBy>("loc");
  const [footprintBy, setFootprintBy] = useState<FootprintBy>("loc");
  const [colorBy, setColorBy] = useState<ColorBy>("churn");
  const [selectedPath, setSelectedPath] = useState<string | null>(
    props.initialSelectedPath ?? null,
  );
  const [hover, setHover] = useState<{ path: string; x: number; y: number } | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CityCameraPreset | null>("iso");
  const [presetToken, setPresetToken] = useState(0);

  const snapshot = ordered[snapshotIndex] ?? null;
  const files = snapshot ? (props.filesBySnapshot[snapshot.id] ?? []) : [];
  const previous = snapshotIndex > 0 ? ordered[snapshotIndex - 1] : null;
  const previousFiles = previous ? (props.filesBySnapshot[previous.id] ?? []) : [];

  const selected = files.find((file) => file.path === selectedPath) ?? null;
  const deltas = useMemo(() => computeCityDeltas(previousFiles, files), [previousFiles, files]);
  const deltaSummary = useMemo(() => summarizeCityDeltas(deltas), [deltas]);
  const selectedDelta = selected
    ? (deltas.find((delta) => delta.path === selected.path) ?? null)
    : null;

  const setPreset = (preset: CityCameraPreset) => {
    setCameraPreset(preset);
    setPresetToken((value) => value + 1);
  };

  return (
    <div className="page page-stack gz-city-page">
      <div className="gz-map-toolbar">
        <div className="gz-map-status">
          <span className="gz-map-pill accent">
            <Building2 size={13} aria-hidden />
            Code City
          </span>
          {snapshot ? (
            <>
              <span className="gz-health-pill tone-ok">
                <Shield size={13} aria-hidden />
                Grade {snapshot.healthGrade ?? "n/a"}
              </span>
              <span className="gitzmo-badge" title={snapshot.commitSha}>
                {snapshot.commitSha.slice(0, 7)} · {snapshot.fileCount} buildings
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
        <Panel title="Code City" className="gz-map-main">
          <div className="gz-map-controls">
            <fieldset className="gz-map-color-by">
              <legend className="gz-map-control-label">Height</legend>
              {(
                [
                  ["loc", "LOC"],
                  ["complexity", "Complexity"],
                  ["churn", "Churn"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={heightBy === value ? "gz-map-chip is-active" : "gz-map-chip"}
                  onClick={() => setHeightBy(value)}
                >
                  {label}
                </button>
              ))}
            </fieldset>
            <fieldset className="gz-map-color-by">
              <legend className="gz-map-control-label">Footprint</legend>
              {(
                [
                  ["loc", "LOC"],
                  ["fanIn", "Fan-in"],
                  ["fanOut", "Fan-out"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={footprintBy === value ? "gz-map-chip is-active" : "gz-map-chip"}
                  onClick={() => setFootprintBy(value)}
                >
                  {label}
                </button>
              ))}
            </fieldset>
            <fieldset className="gz-map-color-by">
              <legend className="gz-map-control-label">Color</legend>
              {(
                [
                  ["churn", "Churn"],
                  ["complexity", "Complexity"],
                  ["authors", "Authors"],
                  ["risk", "Risk"],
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
          </div>

          <div className="gz-city-camera-bar">
            <button type="button" className="gz-map-tool-btn" onClick={() => setPreset("reset")}>
              <RotateCcw size={13} aria-hidden /> Reset view
            </button>
            <button type="button" className="gz-map-tool-btn" onClick={() => setPreset("top")}>
              <Camera size={13} aria-hidden /> Top-down
            </button>
            <button type="button" className="gz-map-tool-btn" onClick={() => setPreset("iso")}>
              <Camera size={13} aria-hidden /> Isometric
            </button>
          </div>

          <div className="gz-city-viewport">
            <Suspense fallback={<p className="muted">Loading Code City…</p>}>
              {files.length ? (
                <CityScene
                  files={files}
                  previousFiles={previousFiles}
                  heightBy={heightBy}
                  footprintBy={footprintBy}
                  colorBy={colorBy}
                  selectedPath={selectedPath}
                  onSelect={setSelectedPath}
                  onHover={(path, point) => {
                    if (!path || !point) {
                      setHover(null);
                      return;
                    }
                    setHover({ path, x: point.x, y: point.y });
                  }}
                  cameraPreset={cameraPreset}
                  presetToken={presetToken}
                />
              ) : (
                <div className="gz-modularity-empty">
                  <EmptyState
                    illustration="indexing"
                    animate
                    size="sm"
                    description="No indexed snapshots yet. Run a code index to raise the city skyline."
                  />
                </div>
              )}
            </Suspense>
            {hover ? (
              <div
                className="gz-city-tooltip"
                style={{ left: hover.x + 14, top: hover.y + 14 }}
                role="tooltip"
              >
                {hover.path.split("/").pop()}
              </div>
            ) : null}
          </div>

          {ordered.length ? (
            <div className="gz-city-scrubber">
              <div className="gz-city-scrubber-meta">
                <span>
                  Snapshot {snapshotIndex + 1} / {ordered.length}
                  {snapshot?.indexedAt
                    ? ` · ${new Date(snapshot.indexedAt).toLocaleDateString()}`
                    : ""}
                </span>
                <span className="gz-city-delta-pills">
                  <span className="gz-city-delta up">
                    +{deltaSummary.grown + deltaSummary.added}
                  </span>
                  <span className="gz-city-delta down">
                    -{deltaSummary.shrunk + deltaSummary.removed}
                  </span>
                  <span className="muted tiny">
                    net {deltaSummary.netLoc >= 0 ? "+" : ""}
                    {deltaSummary.netLoc} LOC
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, ordered.length - 1)}
                value={snapshotIndex}
                onChange={(event) => setSnapshotIndex(Number(event.target.value))}
                aria-valuetext={snapshot?.commitSha.slice(0, 7) ?? "none"}
              />
            </div>
          ) : null}
        </Panel>

        <aside className="gz-map-drawer" aria-label="Building inspector">
          <Panel title={selected ? "Inspector" : "Details"}>
            {!selected ? (
              <div className="gz-map-empty-inspector">
                <EmptyState
                  illustration="generic"
                  size="sm"
                  description="Click a building to inspect metrics and open the commit-pinned GitHub link."
                />
                <dl className="gz-map-metrics">
                  <div>
                    <dt>Buildings</dt>
                    <dd>{files.length}</dd>
                  </div>
                  <div>
                    <dt>Snapshots</dt>
                    <dd>{ordered.length}</dd>
                  </div>
                  <div>
                    <dt>Grown</dt>
                    <dd>{deltaSummary.grown + deltaSummary.added}</dd>
                  </div>
                  <div>
                    <dt>Shrunk</dt>
                    <dd>{deltaSummary.shrunk + deltaSummary.removed}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="gz-map-detail-stack">
                <div className="gz-map-inspector-head">
                  <p className="gz-map-inspector-path" title={selected.path}>
                    {selected.path}
                  </p>
                  <span className="gz-map-pill">
                    {selected.language ?? "file"} · {selected.directory || "/"}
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
                    <dt>Churn</dt>
                    <dd>{selected.commits90d}</dd>
                  </div>
                  <div>
                    <dt>Authors</dt>
                    <dd>{selected.authorCount}</dd>
                  </div>
                  <div>
                    <dt>Fan-in</dt>
                    <dd>{selected.fanIn}</dd>
                  </div>
                  <div>
                    <dt>Fan-out</dt>
                    <dd>{selected.fanOut}</dd>
                  </div>
                </dl>
                {selectedDelta ? (
                  <p
                    className={
                      selectedDelta.deltaLoc >= 0 ? "gz-city-delta up" : "gz-city-delta down"
                    }
                  >
                    {selectedDelta.deltaLoc >= 0 ? "+" : ""}
                    {selectedDelta.deltaLoc} LOC vs previous snapshot
                  </p>
                ) : null}
                {snapshot ? (
                  <a
                    className="sdk-button secondary"
                    href={githubPermalink(props.repoFullName, snapshot.commitSha, selected.path)}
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
