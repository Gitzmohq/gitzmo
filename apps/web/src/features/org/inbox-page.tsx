import { Panel } from "@gitzmo/ui";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { useMemo, useState, useTransition } from "react";
import { EmptyState } from "#/components/illustrations";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RelativeTime } from "#/components/ui/relative-time";
import { markNotificationsRead, type NotificationView } from "#/lib/pr-comments.functions";
import { cn } from "#/lib/utils";

export type InboxFilter = "all" | "unread" | "read";

export function InboxPage(props: {
  orgId: string;
  orgSlug: string;
  orgName: string;
  items: NotificationView[];
  unreadCount: number;
  filter: InboxFilter;
  preview?: boolean;
}) {
  const navigate = useNavigate();
  const [items, setItems] = useState(props.items);
  const [unreadCount, setUnreadCount] = useState(props.unreadCount);
  const [filter, setFilterState] = useState<InboxFilter>(props.filter);
  const [pending, startTransition] = useTransition();

  const visible = useMemo(() => {
    if (filter === "unread") return items.filter((item) => !item.readAt);
    if (filter === "read") return items.filter((item) => item.readAt);
    return items;
  }, [items, filter]);

  const setFilter = (next: InboxFilter) => {
    setFilterState(next);
    if (props.preview) return;
    void navigate({
      to: "/$org/inbox",
      params: { org: props.orgSlug },
      search: { filter: next },
    });
  };

  const markOne = (id: string) => {
    startTransition(async () => {
      if (!props.preview) {
        await markNotificationsRead({ data: { orgId: props.orgId, notificationIds: [id] } });
      }
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, readAt: item.readAt ?? new Date() } : item,
        ),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    });
  };

  const markAll = () => {
    startTransition(async () => {
      if (!props.preview) {
        await markNotificationsRead({ data: { orgId: props.orgId } });
      }
      setItems((current) =>
        current.map((item) => ({ ...item, readAt: item.readAt ?? new Date() })),
      );
      setUnreadCount(0);
    });
  };

  return (
    <div className="page page-stack" data-preview="inbox-page">
      <AppPageHeader
        title="Inbox"
        description="Mentions and replies from pull request discussion."
        breadcrumbs={[
          { label: props.orgName, to: "/$org", params: { org: props.orgSlug } },
          { label: "Inbox" },
        ]}
        actions={
          unreadCount > 0 ? (
            <Button
              type="button"
              className="sdk-button secondary"
              disabled={pending}
              onClick={markAll}
            >
              Mark all read
            </Button>
          ) : null
        }
      />

      <Panel className="settings-panel gitzmo-panel inbox-panel">
        <div className="inbox-filters" role="tablist" aria-label="Notification filters">
          {(["all", "unread", "read"] as const).map((itemFilter) => (
            <button
              key={itemFilter}
              type="button"
              role="tab"
              aria-selected={filter === itemFilter}
              className={cn("inbox-filter", filter === itemFilter && "is-active")}
              onClick={() => setFilter(itemFilter)}
            >
              {itemFilter === "all" ? "All" : itemFilter === "unread" ? "Unread" : "Read"}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <EmptyState
            illustration="inbox"
            title={
              filter === "unread"
                ? "No unread notifications"
                : filter === "read"
                  ? "No read notifications"
                  : "No notifications yet"
            }
            description={
              filter === "all"
                ? "Mentions and workspace updates will show up here."
                : "Try another filter or check back later."
            }
            size="md"
          />
        ) : (
          <ul className="inbox-list">
            {visible.map((item) => (
              <li key={item.id} className={cn("inbox-item", !item.readAt && "is-unread")}>
                <div className="inbox-item-main">
                  <p className="inbox-item-title">{item.title}</p>
                  <p className="inbox-item-body">{item.body}</p>
                  <RelativeTime value={item.createdAt} className="muted tiny" />
                </div>
                <div className="inbox-item-actions">
                  {item.href ? (
                    props.preview ? (
                      <a className="sdk-button secondary" href={item.href}>
                        Open comment
                      </a>
                    ) : (
                      <a
                        className="sdk-button secondary"
                        href={item.href}
                        onClick={() => {
                          if (!item.readAt) markOne(item.id);
                        }}
                      >
                        Open comment
                      </a>
                    )
                  ) : null}
                  {!item.readAt ? (
                    <button
                      type="button"
                      className="pr-comment-action"
                      disabled={pending}
                      onClick={() => markOne(item.id)}
                    >
                      Mark read
                    </button>
                  ) : (
                    <span className="muted tiny">Read</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {props.preview ? (
        <p className="muted tiny">
          <Link to="/ui-gallery/pr-discussion" search={{ collapsed: false }}>
            Open discussion preview
          </Link>
        </p>
      ) : null}
    </div>
  );
}
