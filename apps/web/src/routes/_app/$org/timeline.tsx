import { createFileRoute, notFound } from "@tanstack/react-router";
import { TimelinePage } from "#/features/timeline/timeline-page";
import { hasTimeline } from "#/generated/features";
import { exportTimeline, getTimelinePage } from "#/lib/timeline.functions";

type TimelineSearch = {
  author?: string;
  repo?: string;
  label?: string;
  from?: string;
  to?: string;
  groupBy?: string;
};

export const Route = createFileRoute("/_app/$org/timeline")({
  beforeLoad: () => {
    if (!hasTimeline) throw notFound();
  },
  validateSearch: (search: Record<string, unknown>): TimelineSearch => ({
    author: typeof search.author === "string" ? search.author : undefined,
    repo: typeof search.repo === "string" ? search.repo : undefined,
    label: typeof search.label === "string" ? search.label : undefined,
    from: typeof search.from === "string" ? search.from : undefined,
    to: typeof search.to === "string" ? search.to : undefined,
    groupBy: typeof search.groupBy === "string" ? search.groupBy : "month",
  }),
  loaderDeps: ({ search }) => ({
    author: search.author,
    repo: search.repo,
    label: search.label,
    from: search.from,
    to: search.to,
    groupBy: search.groupBy,
  }),
  loader: async ({ context, deps }) => {
    const orgId = context.organization.id as string;
    return getTimelinePage({
      data: {
        orgId,
        authorLogin: deps.author,
        repoId: deps.repo,
        label: deps.label,
        from: deps.from,
        to: deps.to,
        groupBy: deps.groupBy,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      },
    });
  },
  component: OrgTimelinePage,
});

function OrgTimelinePage() {
  const { organization } = Route.useRouteContext();
  const data = Route.useLoaderData();

  const download = async (format: "markdown" | "csv") => {
    const exported = await exportTimeline({
      data: {
        orgId: organization.id,
        format,
        authorLogin: data.filters.authorLogin,
        repoId: data.filters.repoId,
        label: data.filters.label,
        from: data.filters.from,
        to: data.filters.to,
        groupBy: data.filters.groupBy,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      },
    });
    const blob = new Blob([exported.content], { type: exported.mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `gitzmo-timeline.${exported.extension}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <TimelinePage
      orgSlug={organization.slug}
      orgName={organization.name}
      orgId={organization.id}
      groups={data.groups}
      summary={data.summary}
      filters={{
        authorLogin: data.filters.authorLogin,
        repoId: data.filters.repoId,
        label: data.filters.label,
        from: data.filters.from,
        to: data.filters.to,
        groupBy: data.filters.groupBy,
      }}
      authorOptions={data.authorOptions}
      repoOptions={data.repoOptions}
      labelOptions={data.labelOptions}
      currentUserGithubLogin={data.currentUserGithubLogin}
      onExportMarkdown={() => void download("markdown")}
      onExportCsv={() => void download("csv")}
    />
  );
}
