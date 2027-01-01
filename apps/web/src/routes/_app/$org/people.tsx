import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceTableSkeleton } from "#/components/shell/route-skeletons";
import { OrgPeoplePage } from "#/features/workspace/org-people-page";
import { getOrgPeople } from "#/lib/workspace.functions";

export const Route = createFileRoute("/_app/$org/people")({
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    return getOrgPeople({ data: { orgId } });
  },
  pendingMs: 200,
  pendingMinMs: 300,
  pendingComponent: () => <WorkspaceTableSkeleton title="People" />,
  component: OrgPeopleRoute,
});

function OrgPeopleRoute() {
  const { organization } = Route.useRouteContext();
  const data = Route.useLoaderData();

  return <OrgPeoplePage orgSlug={organization.slug} people={data.people} />;
}
