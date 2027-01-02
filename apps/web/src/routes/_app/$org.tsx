import { SidebarInset, SidebarProvider } from "@gitzmo/ui";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { AppSidebar } from "#/components/shell/app-sidebar";
import { OverviewSkeleton } from "#/components/shell/route-skeletons";
import { ScrollToTopButton } from "#/components/shell/scroll-to-top";
import { ShellHeader } from "#/components/shell/shell-header";
import { getOrganizationBySlug } from "#/lib/org.functions";
import {
  getCachedOrganizationBySlug,
  ROUTE_DATA_CACHE_TTL_MS,
  routeCacheOwnerKey,
  setCachedOrganizationBySlug,
} from "#/lib/route-data-cache";

type OrganizationBySlug = Awaited<ReturnType<typeof getOrganizationBySlug>>;

export const Route = createFileRoute("/_app/$org")({
  beforeLoad: async ({ params, context }) => {
    const ownerKey = routeCacheOwnerKey(context.session) ?? "";
    let organization = ownerKey
      ? getCachedOrganizationBySlug<OrganizationBySlug>(ownerKey, params.org)
      : undefined;
    if (!organization) {
      organization = await getOrganizationBySlug({ data: params.org });
      if (organization && ownerKey) {
        setCachedOrganizationBySlug(ownerKey, params.org, organization, ROUTE_DATA_CACHE_TTL_MS);
      }
    }
    if (!organization) {
      throw redirect({ to: "/onboarding" });
    }
    const organizations = context.organizations;
    return { organization, organizations };
  },
  pendingComponent: OverviewSkeleton,
  pendingMs: 0,
  pendingMinMs: 0,
  staleTime: ROUTE_DATA_CACHE_TTL_MS,
  gcTime: 30 * 60_000,
  component: OrgShell,
});

function OrgShell() {
  const { organization, organizations, session, betaNotice, instanceVersion } =
    Route.useRouteContext();
  // Prefer the active org's logo/name so the switcher updates as soon as settings invalidate.
  const sidebarOrganizations = organizations.map((org) =>
    org.id === organization.id
      ? {
          ...org,
          name: organization.name,
          slug: organization.slug,
          logo: organization.logo ?? null,
        }
      : org,
  );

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
          organizations={sidebarOrganizations}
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
            <ScrollToTopButton />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
