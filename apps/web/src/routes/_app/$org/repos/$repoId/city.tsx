import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { useState, useTransition } from "react";
import { RepoCityPage } from "#/features/city/city-page";
import { hasCity, hasExplain } from "#/generated/features";
import { getRepoCodeCity, triggerCodeReindex } from "#/lib/code.functions";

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
  const [pending, startTransition] = useTransition();
  const [local, setLocal] = useState(() => data);

  const onReindex = () => {
    if (!repo) return;
    startTransition(async () => {
      await triggerCodeReindex({
        data: { orgId: organization.id, repoId: repo.id },
      });
      const next = await getRepoCodeCity({
        data: { orgId: organization.id, repoId: repo.id },
      });
      setLocal(next);
    });
  };

  return (
    <RepoCityPage
      orgSlug={organization.slug}
      orgId={organization.id}
      repoId={repo?.id ?? local.repo.id}
      repoFullName={local.repo.fullName}
      snapshots={local.snapshots}
      filesBySnapshot={local.filesBySnapshot}
      canReindex={local.canReindex}
      onReindex={onReindex}
      reindexPending={pending}
      initialSnapshotId={local.snapshots.at(-1)?.id}
      explainEnabled={hasExplain}
    />
  );
}
