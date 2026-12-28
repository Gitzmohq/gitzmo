import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { useState, useTransition } from "react";
import { BugsPage } from "#/features/bug-detection/bugs-page";
import { hasBugDetection } from "#/generated/features";
import {
  type BugView,
  getRepoBugsDashboard,
  setBugStatus,
  triggerBugScan,
} from "#/lib/bugs.functions";

const repoLayoutRoute = getRouteApi("/_app/$org/repos/$repoId");

export const Route = createFileRoute("/_app/$org/repos/$repoId/bugs")({
  beforeLoad: () => {
    if (!hasBugDetection) throw notFound();
  },
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    return getRepoBugsDashboard({
      data: {
        orgId,
        repoId: params.repoId,
      },
    });
  },
  component: RepoBugsPage,
});

function RepoBugsPage() {
  const { organization } = Route.useRouteContext();
  const { repo } = repoLayoutRoute.useLoaderData();
  const data = Route.useLoaderData();
  const [local, setLocal] = useState(data);
  const [selected, setSelected] = useState<BugView | null>(null);
  const [scanPending, startScan] = useTransition();
  const [, startStatus] = useTransition();

  const refresh = async () => {
    if (!repo) return;
    const next = await getRepoBugsDashboard({
      data: { orgId: organization.id, repoId: repo.id },
    });
    setLocal(next);
    if (selected) {
      setSelected(next.bugs.find((bug) => bug.id === selected.id) ?? null);
    }
  };

  return (
    <BugsPage
      orgSlug={organization.slug}
      repoId={repo?.id ?? ""}
      repoFullName={local.repoFullName}
      stats={local.stats}
      bugs={local.bugs}
      lastScanAt={local.lastScanAt}
      selected={selected}
      onSelect={setSelected}
      scanPending={scanPending}
      onScan={() => {
        if (!repo) return;
        startScan(async () => {
          await triggerBugScan({
            data: { orgId: organization.id, repoId: repo.id, scope: "snapshot" },
          });
          await refresh();
        });
      }}
      onStatus={(id, status) => {
        startStatus(async () => {
          await setBugStatus({ data: { orgId: organization.id, id, status } });
          await refresh();
        });
      }}
    />
  );
}
