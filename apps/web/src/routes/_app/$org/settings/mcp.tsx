import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { SettingsPageSkeleton } from "#/components/shell/route-skeletons";
import { McpSettingsPanel } from "#/features/mcp/mcp-settings-panel";
import { hasMcp } from "#/generated/features";
import {
  createMcpApiKey,
  getMcpSettings,
  revokeMcpApiKey,
} from "#/lib/mcp.functions";

export const Route = createFileRoute("/_app/$org/settings/mcp")({
  beforeLoad: () => {
    if (!hasMcp) throw notFound();
  },
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    return getMcpSettings({ data: { orgId } });
  },
  pendingComponent: () => (
    <SettingsPageSkeleton
      title="API Keys & MCP"
      description="Org-scoped keys for authenticated Streamable HTTP MCP access."
    />
  ),
  pendingMs: 200,
  pendingMinMs: 300,
  component: McpSettingsPage,
});

function McpSettingsPage() {
  const { organization } = Route.useRouteContext();
  const data = Route.useLoaderData();
  const router = useRouter();

  return (
    <div className="page">
      <AppPageHeader
        title="API Keys & MCP"
        description="Org-scoped keys for authenticated Streamable HTTP MCP access."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Settings", to: "/$org/settings/general", params: { org: organization.slug } },
          { label: "API Keys & MCP" },
        ]}
      />
      <McpSettingsPanel
        mcpUrl={data.mcpUrl}
        canManage={data.canManage}
        keys={data.keys}
        snippets={data.snippets}
        onCreate={
          data.canManage
            ? async (name) => {
                const created = await createMcpApiKey({
                  data: { orgId: organization.id, name },
                });
                await router.invalidate();
                return created;
              }
            : undefined
        }
        onRevoke={
          data.canManage
            ? async (keyId) => {
                await revokeMcpApiKey({
                  data: { orgId: organization.id, keyId },
                });
                await router.invalidate();
              }
            : undefined
        }
      />
    </div>
  );
}
