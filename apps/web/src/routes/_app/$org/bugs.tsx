import { createFileRoute, notFound } from "@tanstack/react-router";
import { WorkspaceTableSkeleton } from "#/components/shell/route-skeletons";
import { OrgBugsPage } from "#/features/workspace/org-bugs-page";
import { hasBugDetection } from "#/generated/features";
import { listOrgBugs } from "#/lib/workspace.functions";

type BugsSearch = {
  repo?: string;
  severity?: string;
  status?: string;
  page?: number;
};

export const Route = createFileRoute("/_app/$org/bugs")({
  beforeLoad: () => {
    if (!hasBugDetection) throw notFound();
  },
  validateSearch: (search: Record<string, unknown>): BugsSearch => ({
    repo: typeof search.repo === "string" ? search.repo : undefined,
    severity: typeof search.severity === "string" ? search.severity : undefined,
    status: typeof search.status === "string" ? search.status : undefined,
    page: typeof search.page === "string" ? Number(search.page) || 1 : undefined,
  }),
  loaderDeps: ({ search }) => ({
    repo: search.repo,
    severity: search.severity,
    status: search.status,
    page: search.page,
  }),
  loader: async ({ context, deps }) => {
    const orgId = context.organization.id as string;
    return listOrgBugs({
      data: {
        orgId,
        repoId: deps.repo,
        severity: deps.severity,
        status: deps.status,
        page: deps.page,
      },
    });
  },
  pendingMs: 200,
  pendingMinMs: 300,
  pendingComponent: () => <WorkspaceTableSkeleton title="Bugs" />,
  component: OrgBugsRoute,
});

function OrgBugsRoute() {
  const { organization } = Route.useRouteContext();
  const search = Route.useSearch();
  const data = Route.useLoaderData();

  return (
    <OrgBugsPage
      orgSlug={organization.slug}
      items={data.items}
      total={data.total}
      page={data.page}
      pageSize={data.pageSize}
      stats={data.stats}
      lastScanAt={data.lastScanAt}
      repoId={search.repo}
      severity={search.severity}
      status={search.status}
      repoOptions={data.repoOptions}
    />
  );
}
