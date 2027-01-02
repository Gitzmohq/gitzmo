import { SidebarInset, SidebarProvider } from "@gitzmo/ui";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { AppSidebar } from "#/components/shell/app-sidebar";
import { ShellHeader } from "#/components/shell/shell-header";
import { getOrganizationBySlug } from "#/lib/org.functions";

export const Route = createFileRoute("/_app/$org")({
  beforeLoad: async ({ params, context }) => {
    const organization = await getOrganizationBySlug({ data: params.org });
    if (!organization) {
      throw redirect({ to: "/onboarding" });
    }
    const organizations = context.organizations;
    return { organization, organizations };
  },
  // Reuse org resolution while browsing within the same workspace.
  staleTime: 30_000,
  component: OrgShell,
});

function OrgShell() {
  const { organization, organizations, session, betaNotice, instanceVersion } =
    Route.useRouteContext();

  return (
    <SidebarProvider
      variant="inset"
      collapsible="icon"
      style={
        {
          "--sidebar-width": "16rem",
          "--sidebar-width-collapsed": "3.5rem",
        } as CSSProperties
      }
    >
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="app-shell">
        <AppSidebar
          organizations={organizations}
          activeSlug={organization.slug}
          userEmail={session.user.email}
          userName={session.user.name}
          version={instanceVersion}
        />
        <SidebarInset>
          <ShellHeader
            orgSlug={organization.slug}
            orgId={organization.id}
            orgName={organization.name}
            betaNotice={betaNotice}
          />
          <main id="main" className="app-main">
            <Outlet />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
