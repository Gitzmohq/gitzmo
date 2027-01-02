import { useSidebar } from "@gitzmo/ui";
import { useStore } from "@tanstack/react-store";
import { ChevronsUpDown, LogOut, Moon, Sun } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { authClient } from "#/lib/auth-browser";
import { clearRouteDataCache } from "#/lib/route-data-cache";
import { setTheme, type ThemeMode, uiStore } from "#/stores/ui";

export function UserMenu(props: { email: string; name?: string | null }) {
  const { collapsed } = useSidebar();
  const theme = useStore(uiStore, (state) => state.theme);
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

  const cycleTheme = () => {
    const order: ThemeMode[] = ["light", "dark", "system"];
    const next = order[(order.indexOf(theme) + 1) % order.length] ?? "system";
    setTheme(next);
  };

  const themeLabel =
    theme === "system" ? "Theme: System" : theme === "dark" ? "Theme: Dark" : "Theme: Light";

  return (
    <div className="gz-user-menu" ref={rootRef}>
      <button
        type="button"
        className="gz-user-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={collapsed ? `Account menu for ${props.email}` : undefined}
        title={collapsed ? props.email : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="gz-user-avatar" aria-hidden="true">
          {(props.name || props.email || "A").slice(0, 1).toUpperCase()}
        </span>
        <span className="gz-user-meta">
          <span className="gz-user-name">{props.name || "Account"}</span>
          <span className="gz-user-email">{props.email}</span>
        </span>
        <ChevronsUpDown size={16} className="gz-user-chevron" aria-hidden="true" />
      </button>

      {open ? (
        <div className="gz-user-menu-popover" id={menuId} role="menu">
          <div className="gz-user-menu-heading">
            <p className="gz-user-name">{props.name || "Signed in"}</p>
            <p className="muted tiny">{props.email}</p>
          </div>
          <button
            type="button"
            role="menuitem"
            className="gz-user-menu-item"
            onClick={() => {
              cycleTheme();
            }}
          >
            {theme === "dark" ? (
              <Moon size={16} aria-hidden="true" />
            ) : (
              <Sun size={16} aria-hidden="true" />
            )}
            <span>{themeLabel}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="gz-user-menu-item"
            onClick={() => {
              setOpen(false);
              clearRouteDataCache();
              void authClient.signOut({
                fetchOptions: {
                  onSuccess: () => {
                    window.location.href = "/sign-in";
                  },
                },
              });
            }}
          >
            <LogOut size={16} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
