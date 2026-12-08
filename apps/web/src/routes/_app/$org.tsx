import { SidebarInset, SidebarProvider } from "@gitzmo/ui";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppSidebar } from "#/components/shell/app-sidebar";
import {
  DesktopSidebarTrigger,
  MobileSidebarTrigger,
} from "#/components/shell/icons-panel-trigger";
import { getOrganizationBySlug, listOrganizations } from "#/lib/org.functions";

export const Route = createFileRoute("/_app/$org")({
  beforeLoad: async ({ params, context }) => {
    const organization = await getOrganizationBySlug({ data: params.org });
    if (!organization) {
      throw redirect({ to: "/onboarding" });
    }
    const organizations = context.organizations ?? (await listOrganizations());
    return { organization, organizations };
  },
  component: OrgShell,
});

function OrgShell() {
  const { organization, organizations, session } = Route.useRouteContext();

  return (
    <SidebarProvider>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="app-shell">
        <AppSidebar
          organizations={organizations}
          activeSlug={organization.slug}
          userEmail={session.user.email}
          userName={session.user.name}
        />
        <SidebarInset>
          <header className="gz-topbar">
            <div className="gz-topbar-left">
              <MobileSidebarTrigger />
              <DesktopSidebarTrigger />
            </div>
          </header>
          <main id="main" className="app-main">
            <Outlet />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
