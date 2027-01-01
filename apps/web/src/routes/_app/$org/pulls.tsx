import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceTableSkeleton } from "#/components/shell/route-skeletons";
import { OrgPullsPage } from "#/features/workspace/org-pulls-page";
import { listOrgPullRequests } from "#/lib/workspace.functions";
import type { OrgPullFilter } from "#/lib/workspace-filters";

type PullsSearch = {
  filter?: OrgPullFilter;
  repo?: string;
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

export const Route = createFileRoute("/_app/$org/pulls")({
  validateSearch: (search: Record<string, unknown>): PullsSearch => ({
    filter: parseFilter(search.filter),
    repo: typeof search.repo === "string" ? search.repo : undefined,
    state: typeof search.state === "string" ? search.state : undefined,
    q: typeof search.q === "string" ? search.q : undefined,
    page: typeof search.page === "string" ? Number(search.page) || 1 : undefined,
  }),
  loaderDeps: ({ search }) => ({
    filter: search.filter,
    repo: search.repo,
    state: search.state,
    q: search.q,
    page: search.page,
  }),
  loader: async ({ context, deps }) => {
    const orgId = context.organization.id as string;
    return listOrgPullRequests({
      data: {
        orgId,
        filter: deps.filter,
        repoId: deps.repo,
        state: deps.state,
        q: deps.q,
        page: deps.page,
      },
    });
  },
  pendingMs: 200,
  pendingMinMs: 300,
  pendingComponent: () => <WorkspaceTableSkeleton title="Pull requests" />,
  component: OrgPullsRoute,
});

function OrgPullsRoute() {
  const { organization } = Route.useRouteContext();
  const search = Route.useSearch();
  const data = Route.useLoaderData();

  return (
    <OrgPullsPage
      orgSlug={organization.slug}
      items={data.items}
      total={data.total}
      page={data.page}
      pageSize={data.pageSize}
      filter={search.filter ?? "all"}
      repoId={search.repo}
      state={search.state}
      q={search.q}
      repoOptions={data.repoOptions}
      githubLogin={data.githubLogin}
    />
  );
}
