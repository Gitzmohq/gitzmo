import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpCircle } from "lucide-react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { UiGallerySettingsShell } from "#/components/shell/ui-gallery-settings-shell";
import { Badge } from "#/components/ui/badge";
import { UpdatesPanel } from "#/features/settings/updates-panel";

const previewSettings = {
  canApply: true,
  version: {
    version: "0.1.0",
    gitSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    gitShaShort: "aaaaaaa",
    buildTime: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
    githubRepo: "Gitzmohq/gitzmo",
    githubRef: "main",
  },
  checksEnabled: true,
  checkIntervalMs: 6 * 60 * 60 * 1000,
  result: {
    checkedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    behindBy: 3,
    updateAvailable: true,
    latestSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    latestShaShort: "bbbbbbb",
    compareUrl: "https://github.com/Gitzmohq/gitzmo/compare/aaaaaaa...bbbbbbb",
    commits: [
      {
        sha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        shaShort: "bbbbbbb",
        title: "feat: in-app updates for self-hosted instances",
        url: "https://github.com/Gitzmohq/gitzmo/commit/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        authoredAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      },
      {
        sha: "cccccccccccccccccccccccccccccccccccccccc",
        shaShort: "ccccccc",
        title: "docs: document updater sidecar and Docker socket tradeoff",
        url: "https://github.com/Gitzmohq/gitzmo/commit/cccccccccccccccccccccccccccccccccccccccc",
        authoredAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      },
      {
        sha: "dddddddddddddddddddddddddddddddddddddddd",
        shaShort: "ddddddd",
        title: "fix: bake GITZMO_GIT_SHA into the multi-mode image",
        url: "https://github.com/Gitzmohq/gitzmo/commit/dddddddddddddddddddddddddddddddddddddddd",
        authoredAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      },
    ],
    latestRelease: {
      tag: "v0.1.0",
      name: "v0.1.0",
      url: "https://github.com/Gitzmohq/gitzmo/releases/tag/v0.1.0",
      publishedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
    },
    error: null,
  },
  updater: {
    configured: false,
    state: "unavailable" as const,
    phase: null,
    message: "Updater sidecar is not configured",
    startedAt: null,
    finishedAt: null,
    log: [] as string[],
  },
  updaterConfigured: false,
  manual: {
    compose: [
      "# Docker Compose (from the Gitzmo checkout on the host)",
      "cd /opt/gitzmo",
      "git fetch origin",
      "git checkout main",
      "git pull --ff-only origin main",
      "docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build",
    ].join("\n"),
    gitCheckout: [
      "# Git checkout (pnpm, without Docker)",
      "cd /path/to/gitzmo",
      "git pull --ff-only origin main",
      "pnpm install --frozen-lockfile",
      "pnpm db:migrate",
      "pnpm build",
    ].join("\n"),
  },
};

export const Route = createFileRoute("/ui-gallery/updates")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
    reconnecting:
      search.reconnecting === true ||
      search.reconnecting === 1 ||
      search.reconnecting === "1" ||
      search.reconnecting === "true",
  }),
  component: UiGalleryUpdatesPage,
});

function UiGalleryUpdatesPage() {
  const { reconnecting } = Route.useSearch();
  const initial = reconnecting
    ? {
        ...previewSettings,
        updaterConfigured: true,
        updater: {
          configured: true,
          state: "running" as const,
          phase: "compose",
          message: "Rebuilding services",
          startedAt: new Date(Date.now() - 60_000).toISOString(),
          finishedAt: null,
          log: ["Fetching origin/main", "Building web image", "Restarting containers"],
        },
      }
    : previewSettings;

  return (
    <UiGallerySettingsShell>
      <div className="page page-stack" data-preview="updates-settings-page">
        <AppPageHeader
          title="Updates"
          description="Instance version, available commits on main, and update actions."
          breadcrumbs={[{ label: "My Organization" }, { label: "Settings" }, { label: "Updates" }]}
        />
        <div
          className="gz-topbar"
          data-preview="update-available-indicator"
          style={{ marginBottom: "1rem" }}
        >
          <div className="gz-topbar-left">
            <span className="gz-topbar-title">Updates</span>
          </div>
          <div className="gz-topbar-right">
            <span className="update-available-link" title="Open Settings → Updates">
              <Badge variant="info" className="update-available-badge">
                <ArrowUpCircle size={12} aria-hidden="true" />
                <span>Update available · 3</span>
              </Badge>
            </span>
          </div>
        </div>
        <Panel className="settings-panel">
          <UpdatesPanel orgId="org_preview" initial={initial} previewReconnecting={reconnecting} />
        </Panel>
      </div>
    </UiGallerySettingsShell>
  );
}
