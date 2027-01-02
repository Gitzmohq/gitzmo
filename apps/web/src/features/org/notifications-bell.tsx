import { useRouter } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { type CSSProperties, useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { EmptyState } from "#/components/illustrations";
import { RelativeTime } from "#/components/ui/relative-time";
import {
  listNotifications,
  markNotificationsRead,
  type NotificationView,
} from "#/lib/pr-comments.functions";
import { cn } from "#/lib/utils";

function NotificationsMenu(props: {
  id: string;
  items: NotificationView[];
  unreadCount: number;
  pending: boolean;
  preview?: boolean;
  style?: CSSProperties;
  className?: string;
  onMarkAllRead: () => void;
  onItemClick: (item: NotificationView) => void;
  viewAllHref: string;
  onViewAll: () => void;
}) {
  return (
    <div
      className={cn("notifications-menu", props.className)}
      id={props.id}
      role="menu"
      style={props.style}
    >
      <div className="notifications-menu-header">
        <p className="notifications-menu-title">Notifications</p>
        {props.unreadCount > 0 ? (
          <button
            type="button"
            className="notifications-menu-action"
            disabled={props.pending}
            onClick={props.onMarkAllRead}
          >
            Mark all read
          </button>
        ) : null}
      </div>
      {props.items.length === 0 ? (
        <EmptyState
          illustration="notifications"
          className="notifications-empty"
          size="sm"
          description="No notifications yet."
        />
      ) : (
        <ul className="notifications-list">
          {props.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                role="menuitem"
                className={cn("notifications-item", !item.readAt && "is-unread")}
                onClick={() => props.onItemClick(item)}
              >
                <span className="notifications-item-title">{item.title}</span>
                <span className="notifications-item-body">{item.body}</span>
                <RelativeTime value={item.createdAt} className="muted tiny" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="notifications-menu-footer">
        <a className="notifications-menu-action" href={props.viewAllHref} onClick={props.onViewAll}>
          View all
        </a>
      </div>
    </div>
  );
}

export function NotificationsBell(props: {
  orgId: string;
  orgSlug: string;
  compact?: boolean;
  initialItems?: NotificationView[];
  initialUnreadCount?: number;
  /** Preview mode skips server calls (ui-gallery). */
  preview?: boolean;
  /** Keep the menu open and render it inline (gallery screenshots). */
  forceOpen?: boolean;
}) {
  const router = useRouter();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(Boolean(props.forceOpen));
  const [items, setItems] = useState<NotificationView[]>(props.initialItems ?? []);
  const [unreadCount, setUnreadCount] = useState(props.initialUnreadCount ?? 0);
  const [pending, startTransition] = useTransition();
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const menuWidth = 352;
  const inlineMenu = Boolean(props.forceOpen);

  const refresh = () => {
    if (props.preview) return;
    startTransition(async () => {
      try {
        const result = await listNotifications({ data: { orgId: props.orgId, limit: 20 } });
        setItems(result.items);
        setUnreadCount(result.unreadCount);
      } catch {
        // Keep the shell usable when auth/db is unavailable (local gallery, boot gaps).
        setItems([]);
        setUnreadCount(0);
      }
    });
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh when org changes
  useEffect(() => {
    if (props.preview) return;
    refresh();
  }, [props.orgId, props.preview]);

  useEffect(() => {
    if (props.forceOpen) setOpen(true);
  }, [props.forceOpen]);

  useEffect(() => {
    if (!open || inlineMenu || !buttonRef.current) {
      if (!open) setCoords(null);
      return;
    }
    const update = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const maxLeft = Math.max(8, window.innerWidth - menuWidth - 8);
      setCoords({
        top: rect.bottom + 6,
        left: Math.min(Math.max(8, rect.right - menuWidth), maxLeft),
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, inlineMenu]);

  useEffect(() => {
    if (!open || props.forceOpen) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      const menu = document.getElementById(menuId);
      if (menu?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, menuId, props.forceOpen]);

  const markAllRead = () => {
    if (props.preview) {
      setItems((current) =>
        current.map((item) => ({ ...item, readAt: item.readAt ?? new Date() })),
      );
      setUnreadCount(0);
      return;
    }
    startTransition(async () => {
      await markNotificationsRead({ data: { orgId: props.orgId } });
      setItems((current) =>
        current.map((item) => ({ ...item, readAt: item.readAt ?? new Date() })),
      );
      setUnreadCount(0);
    });
  };

  const onItemClick = (item: NotificationView) => {
    if (!props.preview && !item.readAt) {
      void markNotificationsRead({
        data: { orgId: props.orgId, notificationIds: [item.id] },
      });
      setItems((current) =>
        current.map((row) => (row.id === item.id ? { ...row, readAt: new Date() } : row)),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    }
    if (item.href && !props.preview) {
      setOpen(false);
      router.history.push(item.href);
    }
  };

  const viewAllHref = props.preview
    ? "/ui-gallery/inbox?collapsed=false"
    : `/${props.orgSlug}/inbox`;

  const menuProps = {
    id: menuId,
    items,
    unreadCount,
    pending,
    preview: props.preview,
    onMarkAllRead: markAllRead,
    onItemClick,
    viewAllHref,
    onViewAll: () => {
      if (!props.forceOpen) setOpen(false);
    },
  };

  const portalMenu =
    open && !inlineMenu && coords && typeof document !== "undefined"
      ? createPortal(
          <NotificationsMenu
            {...menuProps}
            style={{ top: coords.top, left: Math.max(8, coords.left) }}
          />,
          document.body,
        )
      : null;

  return (
    <div className={cn("notifications-bell-root", props.compact && "is-compact")} ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className={cn("org-switcher-bell", props.compact && "is-compact")}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          if (props.forceOpen) return;
          setOpen((value) => !value);
          if (!open) refresh();
        }}
      >
        <Bell size={16} aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="org-switcher-bell-count" aria-hidden="true">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>
      {open && inlineMenu ? <NotificationsMenu {...menuProps} className="is-inline" /> : portalMenu}
    </div>
  );
}
