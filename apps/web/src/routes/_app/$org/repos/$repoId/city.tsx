import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { RepoCityPage } from "#/features/city/city-page";
import { useReindexPoll } from "#/features/code-index/use-reindex-poll";
import { hasCity, hasExplain } from "#/generated/features";
import { getRepoCodeCity } from "#/lib/code.functions";

const repoLayoutRoute = getRouteApi("/_app/$org/repos/$repoId");

export const Route = createFileRoute("/_app/$org/repos/$repoId/city")({
  beforeLoad: () => {
    if (!hasCity) throw notFound();
  },
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    return getRepoCodeCity({ data: { orgId, repoId: params.repoId } });
  },
  component: RepoCityRoute,
});

function RepoCityRoute() {
  const { organization } = Route.useRouteContext();
  const { repo } = repoLayoutRoute.useLoaderData();
  const data = Route.useLoaderData();
  const [local, setLocal] = useState(() => data);

  const refresh = useCallback(async () => {
    if (!repo) return;
    const next = await getRepoCodeCity({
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
    <RepoCityPage
      orgSlug={organization.slug}
      orgId={organization.id}
      repoId={repo?.id ?? local.repo.id}
      repoFullName={local.repo.fullName}
      snapshots={local.snapshots}
      filesBySnapshot={local.filesBySnapshot}
      notice={local.notice}
      canReindex={local.canReindex}
      onReindex={reindex.onReindex}
      reindexPending={reindex.pending}
      reindexError={reindex.error}
      initialSnapshotId={local.snapshots.at(-1)?.id}
      explainEnabled={hasExplain}
    />
  );
}
