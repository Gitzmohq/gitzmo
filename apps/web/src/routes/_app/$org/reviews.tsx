import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceTableSkeleton } from "#/components/shell/route-skeletons";
import { OrgReviewsPage } from "#/features/workspace/org-reviews-page";
import { listOrgReviewRuns } from "#/lib/workspace.functions";

type ReviewsSearch = {
  repo?: string;
  status?: string;
  page?: number;
};

export const Route = createFileRoute("/_app/$org/reviews")({
  validateSearch: (search: Record<string, unknown>): ReviewsSearch => ({
    repo: typeof search.repo === "string" ? search.repo : undefined,
    status: typeof search.status === "string" ? search.status : undefined,
    page: typeof search.page === "string" ? Number(search.page) || 1 : undefined,
  }),
  loaderDeps: ({ search }) => ({
    repo: search.repo,
    status: search.status,
    page: search.page,
  }),
  loader: async ({ context, deps }) => {
    const orgId = context.organization.id as string;
    return listOrgReviewRuns({
      data: {
        orgId,
        repoId: deps.repo,
        status: deps.status,
        page: deps.page,
      },
    });
  },
  pendingMs: 200,
  pendingMinMs: 300,
  pendingComponent: () => <WorkspaceTableSkeleton title="Reviews" />,
  component: OrgReviewsRoute,
});

function OrgReviewsRoute() {
  const { organization } = Route.useRouteContext();
  const search = Route.useSearch();
  const data = Route.useLoaderData();

  return (
    <OrgReviewsPage
      orgSlug={organization.slug}
      items={data.items}
      total={data.total}
      page={data.page}
      pageSize={data.pageSize}
      missingAiKey={data.missingAiKey}
      repoId={search.repo}
      status={search.status}
      repoOptions={data.repoOptions}
    />
  );
}
