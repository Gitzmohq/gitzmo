import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { WorkspaceTableSkeleton } from "#/components/shell/route-skeletons";
import { OrgPullsPage } from "#/features/workspace/org-pulls-page";
import { listOrgPullRequests } from "#/lib/workspace.functions";
import type { OrgPullFilter } from "#/lib/workspace-filters";

type RepoPullsSearch = {
  filter?: OrgPullFilter;
  state?: string;
  q?: string;
  page?: number;
};

const FILTERS: OrgPullFilter[] = [
  "all",
  "needs_review",
  "reviewed_by_gitzmo",
  "authored_by_me",
  "mentioning_me",
];

function parseFilter(value: unknown): OrgPullFilter {
  if (typeof value === "string" && (FILTERS as string[]).includes(value)) {
    return value as OrgPullFilter;
  }
  return "all";
}

const repoLayoutRoute = getRouteApi("/_app/$org/repos/$repoId");

export const Route = createFileRoute("/_app/$org/repos/$repoId/pulls/")({
  validateSearch: (search: Record<string, unknown>): RepoPullsSearch => ({
    filter: parseFilter(search.filter),
    state: typeof search.state === "string" ? search.state : undefined,
    q: typeof search.q === "string" ? search.q : undefined,
    page: typeof search.page === "string" ? Number(search.page) || 1 : undefined,
  }),
  loaderDeps: ({ search }) => ({
    filter: search.filter,
    state: search.state,
    q: search.q,
    page: search.page,
  }),
  loader: async ({ context, params, deps }) => {
    const orgId = context.organization.id as string;
    return listOrgPullRequests({
      data: {
        orgId,
        filter: deps.filter,
        repoId: params.repoId,
        state: deps.state,
        q: deps.q,
        page: deps.page,
      },
    });
  },
  pendingMs: 200,
  pendingMinMs: 0,
  pendingComponent: () => <WorkspaceTableSkeleton title="Pull requests" />,
  component: RepoPullsRoute,
});

function RepoPullsRoute() {
  const { organization } = Route.useRouteContext();
  const { repo } = repoLayoutRoute.useLoaderData();
  const search = Route.useSearch();
  const data = Route.useLoaderData();
  const params = Route.useParams();

  return (
    <OrgPullsPage
      orgSlug={organization.slug}
      items={data.items}
      total={data.total}
      page={data.page}
      pageSize={data.pageSize}
      filter={search.filter ?? "all"}
      state={search.state}
      q={search.q}
      repoOptions={data.repoOptions}
      githubLogin={data.githubLogin}
      embedded
      fixedRepoId={params.repoId}
      repoName={repo?.fullName}
    />
  );
}
