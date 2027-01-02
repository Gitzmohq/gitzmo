import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { UiGallerySettingsShell } from "#/components/shell/ui-gallery-settings-shell";
import { ThemeSelector } from "#/features/settings/theme-selector";

export const Route = createFileRoute("/ui-gallery/general")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryGeneralSettingsPage,
});

function UiGalleryGeneralSettingsPage() {
  return (
    <UiGallerySettingsShell>
      <div className="page" data-preview="general-settings">
        <AppPageHeader
          title="General"
          description="Organization name, identity, and appearance."
          breadcrumbs={[{ label: "My Organization" }, { label: "Settings" }, { label: "General" }]}
        />
        <Panel className="settings-panel">
          <div className="stack-form">
            <div className="workspace-logo-settings">
              <div className="workspace-logo-copy">
                <h3 className="workspace-logo-title">Workspace logo</h3>
                <p className="muted tiny">
                  PNG, JPEG, WebP, or GIF up to 512 KB. Shown in the sidebar workspace switcher.
                </p>
              </div>
              <div className="workspace-logo-row">
                <span className="workspace-logo-preview">
                  <img src="/brand/gitzmo-mark.svg" alt="" width={40} height={40} />
                </span>
                <div className="workspace-logo-actions">
                  <button type="button" className="sdk-button secondary">
                    Replace logo
                  </button>
                  <button type="button" className="sdk-button secondary">
                    Remove
                  </button>
                </div>
              </div>
            </div>
            <label className="field" htmlFor="preview-org-name">
              <span>Name</span>
              <input id="preview-org-name" defaultValue="My Organization" />
            </label>
            <label className="field" htmlFor="preview-org-slug">
              <span>Slug</span>
              <input id="preview-org-slug" value="acme" disabled readOnly />
            </label>
            <button type="button" className="sdk-button">
              Save changes
            </button>
          </div>
        </Panel>
        <Panel className="settings-panel">
          <ThemeSelector />
        </Panel>
      </div>
    </UiGallerySettingsShell>
  );
}
