import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { useReindexPoll } from "#/features/code-index/use-reindex-poll";
import { RepoMapPage } from "#/features/map/map-page";
import { hasExplain, hasMap } from "#/generated/features";
import { getRepoCodeMap } from "#/lib/code.functions";

const repoLayoutRoute = getRouteApi("/_app/$org/repos/$repoId");

export const Route = createFileRoute("/_app/$org/repos/$repoId/map")({
  beforeLoad: () => {
    if (!hasMap) throw notFound();
  },
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    return getRepoCodeMap({ data: { orgId, repoId: params.repoId } });
  },
  component: RepoMapRoute,
});

function RepoMapRoute() {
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
    <RepoMapPage
      orgSlug={organization.slug}
      orgId={organization.id}
      repoId={repo?.id ?? local.repo.id}
      repoFullName={local.repo.fullName}
      snapshot={local.snapshot}
      files={local.files}
      edges={local.edges}
      architectureMermaid={local.architectureMermaid}
      notice={local.notice}
      canReindex={local.canReindex}
      onReindex={reindex.onReindex}
      reindexPending={reindex.pending}
      reindexError={reindex.error}
      explainEnabled={hasExplain}
    />
  );
}
