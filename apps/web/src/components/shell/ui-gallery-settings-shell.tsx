import { SettingsSidebar } from "@gitzmo/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { Brain, Database, KeyRound, RefreshCw, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";

const items = [
  {
    id: "general",
    label: "General",
    icon: <SlidersHorizontal size={16} aria-hidden="true" />,
    to: "/ui-gallery/general" as const,
  },
  {
    id: "mcp",
    label: "API Keys & MCP",
    icon: <KeyRound size={16} aria-hidden="true" />,
    to: "/ui-gallery/mcp-settings" as const,
  },
  {
    id: "database",
    label: "Database",
    icon: <Database size={16} aria-hidden="true" />,
    to: "/ui-gallery/database" as const,
  },
  {
    id: "updates",
    label: "Updates",
    icon: <RefreshCw size={16} aria-hidden="true" />,
    to: "/ui-gallery/updates" as const,
  },
  {
    id: "skeleton",
    label: "Loading",
    icon: <Brain size={16} aria-hidden="true" />,
    to: "/ui-gallery/settings-skeleton" as const,
  },
] as const;
/** Mirrors the workspace settings shell for UI gallery previews. */
export function UiGallerySettingsShell(props: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="settings-shell">
      <SettingsSidebar
        title="Settings"
        items={items.map((item) => ({
          id: item.id,
          label: item.label,
          icon: item.icon,
          active: pathname === item.to,
          renderLink: ({ className, children, ...rest }) => (
            <Link to={item.to} search={{ collapsed: false }} className={className} {...rest}>
              {children}
            </Link>
          ),
        }))}
      />
      <div className="settings-shell-content">{props.children}</div>
    </div>
  );
}
