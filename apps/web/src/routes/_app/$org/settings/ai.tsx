import { canManageAiKey } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { SettingsPageSkeleton } from "#/components/shell/route-skeletons";
import { AiSettingsForm } from "#/features/settings/ai-settings-form";
import { getAiProviderCatalog, getOrgAiSettings } from "#/lib/ai.functions";

export const Route = createFileRoute("/_app/$org/settings/ai")({
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    const [catalog, settings] = await Promise.all([
      getAiProviderCatalog(),
      getOrgAiSettings({ data: { orgId } }),
    ]);
    return { catalog, settings };
  },
  pendingComponent: () => (
    <SettingsPageSkeleton
      title="AI"
      description="Bring-your-own-key provider settings for AI pull request reviews."
    />
  ),
  pendingMs: 200,
  pendingMinMs: 300,
  component: AiSettingsPage,
});

function AiSettingsPage() {
  const { organization, session } = Route.useRouteContext();
  const { catalog, settings } = Route.useLoaderData();
  const membership = organization.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  const canManage = membership ? canManageAiKey(membership.role) : false;

  return (
    <div className="page">
      <AppPageHeader
        title="AI"
        description="Bring-your-own-key provider settings for AI pull request reviews."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Settings", to: "/$org/settings/general", params: { org: organization.slug } },
          { label: "AI" },
        ]}
      />
      <Panel className="settings-panel">
        <AiSettingsForm
          orgId={organization.id}
          canManage={canManage}
          catalog={catalog.providers}
          initial={settings}
        />
      </Panel>
    </div>
  );
}
