import { useSidebar } from "@gitzmo/ui";
import { useNavigate } from "@tanstack/react-router";
import { Bell, ChevronsUpDown, Plus } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { authClient } from "#/lib/auth-browser";
import { cn } from "#/lib/utils";

type Org = { id: string; name: string; slug: string; logo?: string | null };

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "G";
  const first = parts[0] ?? "";
  const second = parts[1] ?? "";
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.slice(0, 1)}${second.slice(0, 1)}`.toUpperCase();
}

function OrgAvatar(props: { name: string; logo?: string | null; compact?: boolean }) {
  if (props.logo) {
    return (
      <span className={cn("org-switcher-avatar", props.compact && "is-compact")}>
        <img src={props.logo} alt="" width={20} height={20} />
      </span>
    );
  }
  return (
    <span className={cn("org-switcher-avatar has-logo", props.compact && "is-compact")}>
      <img src="/brand/gitzmo-mark-light.svg" alt="" width={16} height={16} />
      <span className="sr-only">{initials(props.name)}</span>
    </span>
  );
}

type MenuCoords = { top: number; left: number; minWidth: number };

export function OrgSwitcher(props: {
  organizations: Org[];
  activeSlug: string;
  notificationCount?: number;
}) {
  const navigate = useNavigate();
  const { collapsed, mobileOpen } = useSidebar();
  const compact = collapsed && !mobileOpen;
  const active = props.organizations.find((item) => item.slug === props.activeSlug);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const count = props.notificationCount ?? 0;

  // Reposition when the trigger width changes (expanded ↔ icon-collapsed).
  // biome-ignore lint/correctness/useExhaustiveDependencies: compact is the layout signal
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setCoords(null);
      return;
    }
    const update = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const minWidth = Math.max(rect.width, 16 * 16);
      const maxLeft = window.innerWidth - Math.min(22 * 16, window.innerWidth - 16) - 8;
      setCoords({
        top: rect.bottom + 6,
        left: Math.min(rect.left, Math.max(8, maxLeft)),
        minWidth,
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, compact]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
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
  }, [open]);

  const switchOrg = async (org: Org) => {
    setOpen(false);
    await authClient.organization.setActive({ organizationId: org.id });
    await navigate({ to: "/$org", params: { org: org.slug } });
  };

  const menu =
    open && coords && typeof document !== "undefined"
      ? createPortal(
          <div
            className="org-switcher-menu is-portal"
            id={menuId}
            role="menu"
            ref={menuRef}
            style={{
              top: coords.top,
              left: coords.left,
              minWidth: coords.minWidth,
            }}
          >
            <p className="org-switcher-menu-label" id={`${menuId}-label`}>
              Workspaces
            </p>
            <ul className="org-switcher-list" aria-labelledby={`${menuId}-label`}>
              {props.organizations.map((org) => {
                const isActive = org.slug === props.activeSlug;
                return (
                  <li key={org.id}>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      className={cn("org-switcher-item", isActive && "is-active")}
                      onClick={() => void switchOrg(org)}
                    >
                      <OrgAvatar name={org.name} logo={org.logo} />
                      <span className="org-switcher-item-name">{org.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="org-switcher-menu-footer">
              <button
                type="button"
                role="menuitem"
                className="org-switcher-item"
                onClick={() => {
                  setOpen(false);
                  void navigate({ to: "/onboarding" });
                }}
              >
                <span className="org-switcher-avatar org-switcher-avatar-muted" aria-hidden="true">
                  <Plus size={14} aria-hidden="true" />
                </span>
                <span className="org-switcher-item-name">Create workspace</span>
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={cn("org-switcher-row", compact && "is-compact")}>
      <div className={cn("org-switcher", compact && "is-compact")}>
        <button
          type="button"
          className="org-switcher-trigger"
          ref={triggerRef}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={active ? `Organization: ${active.name}` : "Select organization"}
          title={active?.name ?? "Organization"}
          onClick={() => setOpen((value) => !value)}
        >
          <OrgAvatar name={active?.name ?? "Gitzmo"} logo={active?.logo} compact={compact} />
          {!compact ? (
            <>
              <span className="org-switcher-meta">
                <span className="org-switcher-name">{active?.name ?? "Select organization"}</span>
              </span>
              <ChevronsUpDown size={16} className="org-switcher-chevrons" aria-hidden="true" />
            </>
          ) : null}
        </button>
        {menu}
      </div>

      <button
        type="button"
        className={cn("org-switcher-bell", compact && "is-compact")}
        aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
      >
        <Bell size={16} aria-hidden="true" />
        {count > 0 ? (
          <span className="org-switcher-bell-count" aria-hidden="true">
            {count > 9 ? "9+" : count}
          </span>
        ) : null}
      </button>
    </div>
  );
}
