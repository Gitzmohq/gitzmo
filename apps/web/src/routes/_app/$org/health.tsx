import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceCardsSkeleton } from "#/components/shell/route-skeletons";
import { OrgHealthPage } from "#/features/workspace/org-health-page";
import { getOrgCodeHealth } from "#/lib/workspace.functions";

export const Route = createFileRoute("/_app/$org/health")({
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    return getOrgCodeHealth({ data: { orgId } });
  },
  pendingMs: 200,
  pendingMinMs: 300,
  pendingComponent: WorkspaceCardsSkeleton,
  component: OrgHealthRoute,
});

function OrgHealthRoute() {
  const { organization } = Route.useRouteContext();
  const data = Route.useLoaderData();

  return <OrgHealthPage orgSlug={organization.slug} items={data.items} />;
}
