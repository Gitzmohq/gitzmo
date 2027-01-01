import { createFileRoute } from "@tanstack/react-router";
import { previewNotifications } from "#/features/github/pr-comments-preview-seed";
import { type InboxFilter, InboxPage } from "#/features/org/inbox-page";

export const Route = createFileRoute("/ui-gallery/inbox")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
    filter:
      search.filter === "unread" || search.filter === "read"
        ? (search.filter as InboxFilter)
        : "all",
  }),
  component: UiGalleryInboxPage,
});

function UiGalleryInboxPage() {
  const { filter } = Route.useSearch();
  return (
    <InboxPage
      orgId="org_preview"
      orgSlug="acme"
      orgName="My Organization"
      items={previewNotifications}
      unreadCount={previewNotifications.filter((item) => !item.readAt).length}
      filter={filter}
      preview
    />
  );
}
