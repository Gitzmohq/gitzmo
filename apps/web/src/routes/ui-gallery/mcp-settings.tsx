import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { McpSettingsPanel } from "#/features/mcp/mcp-settings-panel";
import {
  previewMcpKeys,
  previewMcpSnippets,
  previewMcpUrl,
} from "#/features/mcp/preview-seed";

export const Route = createFileRoute("/ui-gallery/mcp-settings")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryMcpSettingsPage,
});

function UiGalleryMcpSettingsPage() {
  const [keys, setKeys] = useState(previewMcpKeys);

  return (
    <div className="page page-stack" data-preview="mcp-settings-page">
      <AppPageHeader
        title="API Keys & MCP"
        description="Org-scoped keys for authenticated Streamable HTTP MCP access."
        breadcrumbs={[
          { label: "My Organization" },
          { label: "Settings" },
          { label: "API Keys & MCP" },
        ]}
        actions={
          <Link
            to="/ui-gallery/repos"
            search={{ collapsed: false }}
            className="sdk-button secondary"
          >
            Back to repos
          </Link>
        }
      />
      <McpSettingsPanel
        mcpUrl={previewMcpUrl}
        canManage
        keys={keys}
        snippets={previewMcpSnippets}
        onCreate={async (name) => {
          const key = {
            id: `apk_preview_${Date.now()}`,
            name,
            start: "gz_new1",
            prefix: "gz_",
            enabled: true,
            expiresAt: null,
            createdAt: new Date().toISOString(),
          };
          setKeys((prev) => [key, ...prev]);
          return {
            rawKey: "gz_preview_copy_once_secret_value",
            key,
          };
        }}
        onRevoke={async (keyId) => {
          setKeys((prev) =>
            prev.map((row) => (row.id === keyId ? { ...row, enabled: false } : row)),
          );
        }}
      />
    </div>
  );
}
