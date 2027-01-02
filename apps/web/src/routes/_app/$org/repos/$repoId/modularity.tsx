import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { useReindexPoll } from "#/features/code-index/use-reindex-poll";
import { RepoModularityPage } from "#/features/modularity/modularity-page";
import { hasExplain, hasModularity } from "#/generated/features";
import { getRepoCodeMap } from "#/lib/code.functions";

const repoLayoutRoute = getRouteApi("/_app/$org/repos/$repoId");

export const Route = createFileRoute("/_app/$org/repos/$repoId/modularity")({
  beforeLoad: () => {
    if (!hasModularity) throw notFound();
  },
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    return getRepoCodeMap({ data: { orgId, repoId: params.repoId } });
  },
  component: RepoModularityRoute,
});

function RepoModularityRoute() {
  const { organization } = Route.useRouteContext();
  const { repo } = repoLayoutRoute.useLoaderData();
  const data = Route.useLoaderData();
  const [local, setLocal] = useState(() => data);

  const refresh = useCallback(async () => {
    if (!repo) return;
    const next = await getRepoCodeMap({
      data: { orgId: organization.id, repoId: repo.id },
    });
    setLocal(next);
  }, [organization.id, repo]);

  const reindex = useReindexPoll({
    orgId: organization.id,
    repoId: repo?.id,
    refresh,
  });

  return (
    <RepoModularityPage
      orgSlug={organization.slug}
      orgId={organization.id}
      repoId={repo?.id ?? local.repo.id}
      repoFullName={local.repo.fullName}
      snapshot={local.snapshot}
      files={local.files}
      edges={local.edges}
      notice={local.notice}
      canReindex={local.canReindex}
      onReindex={reindex.onReindex}
      reindexPending={reindex.pending}
      reindexError={reindex.error}
      explainEnabled={hasExplain}
    />
  );
}
