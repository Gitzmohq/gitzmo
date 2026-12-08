import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { SettingsNav } from "#/components/shell/settings-nav";

export const Route = createFileRoute("/_app/$org/settings")({
  beforeLoad: ({ location, params }) => {
    const normalized = location.pathname.replace(/\/$/, "");
    if (normalized.endsWith("/settings")) {
      throw redirect({
        to: "/$org/settings/general",
        params: { org: params.org },
      });
    }
  },
  component: SettingsLayout,
});

function SettingsLayout() {
  const { organization } = Route.useRouteContext();

  return (
    <div className="settings-shell">
      <SettingsNav orgSlug={organization.slug} />
      <div className="settings-shell-content">
        <Outlet />
      </div>
    </div>
  );
}
