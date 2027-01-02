import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { UiGallerySettingsShell } from "#/components/shell/ui-gallery-settings-shell";
import { DatabasePanel } from "#/features/settings/database-panel";
import { manualDatabaseUrlCommand } from "#/lib/database-settings-shared";

const previewSettings = {
  canManage: true as const,
  current: {
    masked: "postgres://***@db.example.com/gitzmo",
    host: "db.example.com",
    database: "gitzmo",
    port: null as string | null,
  },
  bundledPasswordConfigured: false,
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
  manualCommand: manualDatabaseUrlCommand(),
};

export const Route = createFileRoute("/ui-gallery/database")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryDatabasePage,
});

function UiGalleryDatabasePage() {
  return (
    <UiGallerySettingsShell>
      <div className="page page-stack" data-preview="database-settings-page">
        <AppPageHeader
          title="Database"
          description="Instance Postgres connection URI for this self-hosted install."
          breadcrumbs={[
            { label: "My Organization" },
            { label: "Settings" },
            { label: "Database" },
          ]}
        />
        <Panel className="settings-panel">
          <DatabasePanel orgId="org_preview" initial={previewSettings} />
        </Panel>
      </div>
    </UiGallerySettingsShell>
  );
}
