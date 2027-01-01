import { createFileRoute } from "@tanstack/react-router";
import { type InboxFilter, InboxPage } from "#/features/org/inbox-page";
import { listNotifications } from "#/lib/pr-comments.functions";

function parseFilter(value: unknown): InboxFilter {
  return value === "unread" || value === "read" ? value : "all";
}

export const Route = createFileRoute("/_app/$org/inbox")({
  validateSearch: (search: Record<string, unknown>) => ({
    filter: parseFilter(search.filter),
  }),
  loaderDeps: ({ search }) => ({ filter: search.filter }),
  loader: async ({ context, deps }) => {
    const orgId = context.organization.id as string;
    try {
      const result = await listNotifications({
        data: { orgId, limit: 100, filter: deps.filter },
      });
      return { ...result, error: null as string | null };
    } catch (error) {
      return {
        items: [],
        unreadCount: 0,
        error: error instanceof Error ? error.message : "Failed to load inbox",
      };
    }
  },
  component: InboxRoutePage,
});

function InboxRoutePage() {
  const { organization } = Route.useRouteContext();
  const { filter } = Route.useSearch();
  const data = Route.useLoaderData();

  return (
    <>
      {data.error ? (
        <p className="status-warn" role="alert">
          {data.error}
        </p>
      ) : null}
      <InboxPage
        orgId={organization.id}
        orgSlug={organization.slug}
        orgName={organization.name}
        items={data.items}
        unreadCount={data.unreadCount}
        filter={filter}
      />
    </>
  );
}
