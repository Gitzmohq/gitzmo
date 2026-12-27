import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { useState, useTransition } from "react";
import { RepoMapPage } from "#/features/map/map-page";
import { hasExplain, hasMap } from "#/generated/features";
import { getRepoCodeMap, triggerCodeReindex } from "#/lib/code.functions";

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
  const [pending, startTransition] = useTransition();
  const [local, setLocal] = useState(() => data);

  const onReindex = () => {
    if (!repo) return;
    startTransition(async () => {
      await triggerCodeReindex({
        data: { orgId: organization.id, repoId: repo.id },
      });
      const next = await getRepoCodeMap({
        data: { orgId: organization.id, repoId: repo.id },
      });
      setLocal(next);
    });
  };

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
      canReindex={local.canReindex}
      onReindex={onReindex}
      reindexPending={pending}
      explainEnabled={hasExplain}
    />
  );
}
