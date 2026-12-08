import { IconPlug, IconSliders, IconUsers, SettingsSidebar } from "@gitzmo/ui";
import { Link, useRouterState } from "@tanstack/react-router";

export function SettingsNav(props: { orgSlug: string }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const items = [
    {
      id: "general",
      label: "General",
      icon: <IconSliders />,
      active: pathname.endsWith("/settings/general"),
      to: "/$org/settings/general" as const,
    },
    {
      id: "connections",
      label: "Connections",
      icon: <IconPlug />,
      active: pathname.endsWith("/settings/connections"),
      to: "/$org/settings/connections" as const,
    },
    {
      id: "members",
      label: "Members",
      icon: <IconUsers />,
      active: pathname.endsWith("/settings/members"),
      to: "/$org/settings/members" as const,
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
