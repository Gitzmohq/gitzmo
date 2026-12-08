import { useSidebar } from "@gitzmo/ui";
import { useNavigate } from "@tanstack/react-router";
import { ChevronsUpDown, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { authClient } from "#/lib/auth-browser";
import { cn } from "#/lib/utils";

type Org = { id: string; name: string; slug: string };

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "G";
  const first = parts[0] ?? "";
  const second = parts[1] ?? "";
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.slice(0, 1)}${second.slice(0, 1)}`.toUpperCase();
}
export function OrgSwitcher(props: { organizations: Org[]; activeSlug: string }) {
  const navigate = useNavigate();
  const { collapsed, mobileOpen } = useSidebar();
  const compact = collapsed && !mobileOpen;
  const active = props.organizations.find((item) => item.slug === props.activeSlug);
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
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

  return (
    <div className={cn("org-switcher", compact && "is-compact")} ref={rootRef}>
      <button
        type="button"
        className="org-switcher-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={active ? `Organization: ${active.name}` : "Select organization"}
        title={active?.name ?? "Organization"}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="org-switcher-avatar" aria-hidden="true">
          {active ? initials(active.name) : "G"}
        </span>
        {!compact ? (
          <>
            <span className="org-switcher-meta">
              <span className="org-switcher-name">{active?.name ?? "Select organization"}</span>
            </span>
            <ChevronsUpDown size={16} className="org-switcher-chevrons" aria-hidden="true" />
          </>
        ) : null}
      </button>

      {open ? (
        <div className="org-switcher-menu" id={menuId} role="menu">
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
                    <span className="org-switcher-avatar" aria-hidden="true">
                      {initials(org.name)}
                    </span>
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
        </div>
      ) : null}
    </div>
  );
}
