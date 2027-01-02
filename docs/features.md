# Optional features

Gitzmo ships optional modules as installable workspace packages. Enable only what you need; disabled features are omitted from nav, repo tabs, overview widgets, and worker handlers.

## Feature CLI

```bash
pnpm features                     # interactive: arrows, Space to toggle, Enter to confirm
pnpm gitzmo features              # same CLI via the gitzmo entrypoint
pnpm features --features analytics,timeline
pnpm features --all
pnpm features --none              # core app only (CI / Docker)
pnpm features --features map,city,explain,mcp -y
```

Self-host database setup is a different command: `pnpm gitzmo setup` (see [self-hosting.md](./self-hosting.md)).

Selection is saved to `gitzmo.features.json`. Set `GITZMO_FEATURES` to override the file in CI or Docker (`all`, `none`, or a comma-separated list). The CLI regenerates typed registries under `apps/web|api|worker/src/generated/`.

## Catalog

| ID              | Depends on   | What you get                                                           |
| --------------- | ------------ | ---------------------------------------------------------------------- |
| `analytics`     | -            | Workflow Analytics dashboards and Overview snapshot                    |
| `timeline`      | -            | Cross-repo Merged PR Timeline and Recently shipped widget              |
| `code-index`    | -            | Shared source indexer, health grades, Overview code-health widget      |
| `map`           | `code-index` | Repo Map (dependencies + architecture) tab                             |
| `impact`        | `code-index` | PR blast-radius panel and `code.impact` job                            |
| `modularity`    | `code-index` | 2D Louvain modularity graph tab                                        |
| `city`          | `code-index` | 3D Code City tab with historical scrubbing                             |
| `explain`       | `code-index` | AI Explain drawer + impact-aware review context                        |
| `bug-detection` | `code-index` | Evidence-gated Bugs tab + Overview widget, `code.bugscan`, `/llms.txt` |
| `mcp`           | -            | Streamable HTTP `/mcp` tools and Settings → MCP                        |

Selecting map, impact, modularity, city, explain, or bug-detection also enables `code-index`.

## Organization Overview

The org Overview is a customizable 3-column daily command center:

- Core widgets always available (including `--none`): stats, setup checklist, needs attention, recent AI reviews, CI health, quick links
- Chart widgets (ECharts): PR and review activity, AI review verdicts, CI check health trend, top active repositories, findings by severity, contributor activity
- Feature widgets appear when modules are enabled (analytics, timeline, code-index, bug-detection)
- Enter **Customize** to edit the layout in place: drag and drop widgets on the grid to reorder them, drag any widget's right edge to resize across 1, 2, or 3 columns, and drag the bottom edge (or bottom-right corner) to resize height. Stacked tiles keep the default grid gap; taller tiles grow the card itself (content top-aligned), and shorter tiles scroll inside the card
- Open **Manage widgets** from the Customize edit bar to toggle visibility or reorder the full list; use **Reset to default** when you want the stock layout back
- Layout (`order`, `visible`, `colSpan`, `rowSpan`) persists per user per org (`org_overview_preference` under FORCE RLS). Missing `rowSpan` on older saves means auto height.

## Code Index, Map, and Impact

- **Code Index** clones and parses the repo into a dependency graph with metrics and a health grade.
- **Map** (`/$org/repos/$repoId/map`) shows an interactive dependency graph and a Mermaid architecture view.
- **Impact** adds a blast-radius panel on pull requests (hop-1 / hop-2 dependents, cycles, affected tests, risk). When ready, AI reviews receive a structured `impactSummary`.

After enabling, re-index from the Map tab. Apply migration `0009_code_index`.

## Modularity and Code City

- **Modularity** (`/$org/repos/$repoId/modularity`): clustered 2D graph with color/size axes, circular-dependency highlights, search, and inspector.
- **Code City** (`/$org/repos/$repoId/city`): 3D treemap city with height/footprint/color metrics, camera presets, and historical snapshot scrubbing.

Worker job `retention.sweep` prunes old code-index snapshots (never the latest) plus stale analytics and impact rows. Tune with `GITZMO_RETENTION_DAYS` and `GITZMO_RETENTION_KEEP_SNAPSHOTS`.

## AI Explain

Enable `explain` (requires `code-index` and a configured org AI key):

- Explain drawer on Map, Modularity, and Code City (generate on explicit action)
- Scopes: repo, folder, file, architecture
- Cached on `code_explanation` (migration `0010_code_explanation`) with secret redaction and ignored-path filtering
- Daily token budget: `GITZMO_EXPLAIN_DAILY_TOKEN_LIMIT` (default `200000`)

## Bug detection

Enable `bug-detection` (requires `code-index` and an org AI key for scans):

- Repo tab `/$org/repos/$repoId/bugs` with stats, filters, detail drawer, triage, and last bug scan time
- Organization Overview **Bugs** widget (`bugs-snapshot`) with org-wide critical/high, confirmed/fixed, top languages/verifiers, and last org bug scan time
- Scans stay manual / on-demand (`Run bug scan`, `POST /v1/bugs/scan`, MCP `detect_bugs`). Incoming PRs do not auto-enqueue `code.bugscan`
- Worker job `code.bugscan` (PR, paths, or snapshot scope) with an evidence gate; successful runs stamp `repo.last_bug_scan_at`
- Authenticated API: `/v1/bugs`, `/v1/bugs.json`, `/v1/bugs/scan`
- Agent docs: `/llms.txt`, `/SKILL.md`, `/docs/*.md`, skill at `skills/gitzmo-bugs/SKILL.md`
- Language playbooks: TypeScript (`tla-ts`, `oxlint`), Python (`ruff`), Go (`golangci-lint`), Rust (`Kani`), SQL/RLS, and Semgrep
- Apply migrations `0011_bug_detection` and `0012_repo_last_bug_scan`

## MCP server

Enable `mcp`:

- Streamable HTTP endpoint: `{API_URL}/mcp` (returns 501 when disabled)
- Org-scoped Better Auth API keys (`gz_` prefix), managed at `/$org/settings/mcp`
- Auth: `Authorization: Bearer <key>` or `x-api-key`
- Org-RLS tools:
  1. `list_repos`
  2. `get_repo_architecture`
  3. `get_file_dependencies`
  4. `get_blast_radius`
  5. `get_code_hotspots`
  6. `get_review_analytics`
  7. `detect_bugs`, `list_bugs`, `get_bug`, `report_bug`, `update_bug_status` (when bug-detection is enabled)

The settings page includes Cursor, Claude Code, and Codex client snippets.

## Screenshots

![Organization Overview 3-column dashboard with chart widgets](./screenshots/features/org-overview.png)

![Overview Customize mode with edit bar, drag handles, and right-edge resize grips](./screenshots/features/org-overview-customize.png)

![Repository dependency map with inspector drawer](./screenshots/features/repo-map.png)

![PR blast-radius impact panel with risk summary and affected files](./screenshots/features/pr-impact.png)

![Modularity 2D community graph with circular dependency highlights](./screenshots/features/modularity-2d.png)

![Code City 3D visualization with metric controls and snapshot scrubber](./screenshots/features/code-city-3d.png)

![AI Explain drawer with rendered architecture diagram](./screenshots/features/ai-explain.png)

![Bugs tab with evidence-gated findings and last bug scan time](./screenshots/features/bugs-tab.png)

![Bug detail drawer with opaque panel and padded code blocks](./screenshots/features/bugs-drawer.png)

![MCP settings page with API keys and client snippets](./screenshots/features/mcp-settings.png)
