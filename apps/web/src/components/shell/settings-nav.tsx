import { SettingsSidebar } from "@gitzmo/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { Brain, Database, KeyRound, Plug, RefreshCw, SlidersHorizontal, Users } from "lucide-react";
import { hasMcp } from "#/generated/features";

export function SettingsNav(props: { orgSlug: string }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const items = [
    {
      id: "general",
      label: "General",
      icon: <SlidersHorizontal size={16} aria-hidden="true" />,
      active: pathname.endsWith("/settings/general"),
      to: "/$org/settings/general" as const,
    },
    {
      id: "connections",
      label: "Connections",
      icon: <Plug size={16} aria-hidden="true" />,
      active: pathname.endsWith("/settings/connections"),
      to: "/$org/settings/connections" as const,
    },
    {
      id: "ai",
      label: "AI",
      icon: <Brain size={16} aria-hidden="true" />,
      active: pathname.endsWith("/settings/ai"),
      to: "/$org/settings/ai" as const,
    },
    ...(hasMcp
      ? [
          {
            id: "mcp",
            label: "API Keys & MCP",
            icon: <KeyRound size={16} aria-hidden="true" />,
            active: pathname.endsWith("/settings/mcp"),
            to: "/$org/settings/mcp" as const,
          },
        ]
      : []),
    {
      id: "members",
      label: "Members",
      icon: <Users size={16} aria-hidden="true" />,
      active: pathname.endsWith("/settings/members"),
      to: "/$org/settings/members" as const,
    },
    {
      id: "database",
      label: "Database",
      icon: <Database size={16} aria-hidden="true" />,
      active: pathname.endsWith("/settings/database"),
      to: "/$org/settings/database" as const,
    },
    {
      id: "updates",
      label: "Updates",
      icon: <RefreshCw size={16} aria-hidden="true" />,
      active: pathname.endsWith("/settings/updates"),
      to: "/$org/settings/updates" as const,
    },
  ];

  return (
    <SettingsSidebar
      title="Settings"
      items={items.map((item) => ({
        id: item.id,
        label: item.label,
        icon: item.icon,
        active: item.active,
        renderLink: ({ className, children, ...rest }) => (
          <Link
            to={item.to}
            params={{ org: props.orgSlug }}
            search={item.id === "connections" ? {} : undefined}
            className={className}
            {...rest}
          >
            {children}
          </Link>
        ),
      }))}
    />
  );
}
