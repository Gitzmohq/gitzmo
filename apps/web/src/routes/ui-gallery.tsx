import { SidebarInset, SidebarProvider } from "@gitzmo/ui";
import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { AppSidebar } from "#/components/shell/app-sidebar";
import { ScrollToTopButton } from "#/components/shell/scroll-to-top";
import { ShellHeader } from "#/components/shell/shell-header";

export const Route = createFileRoute("/ui-gallery")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed:
      search.collapsed === true ||
      search.collapsed === 1 ||
      search.collapsed === "1" ||
      search.collapsed === "true",
  }),
  beforeLoad: () => {
    const enabled = process.env.GITZMO_UI_PREVIEW === "1" || process.env.NODE_ENV !== "production";
    if (!enabled) throw notFound();
  },
  component: UiGalleryShell,
});

export const mockOrgs = [
  {
    id: "org_1",
    name: "My Organization",
    slug: "acme",
    logo: "/brand/gitzmo-mark-light.svg",
  },
  { id: "org_2", name: "Gitzmo Labs", slug: "gitzmo-labs" },
];

export const mockRepos = [
  {
    id: "1",
    fullName: "acme/platform",
    name: "platform",
    private: true,
    syncStatus: "synced",
    enabled: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 240).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
    openPrCount: 7,
  },
  {
    id: "2",
    fullName: "acme/docs",
    name: "docs",
    private: false,
    syncStatus: "syncing",
    enabled: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 120).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
    openPrCount: 2,
  },
  {
    id: "3",
    fullName: "acme/legacy-api",
    name: "legacy-api",
    private: true,
    syncStatus: "error",
    enabled: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 400).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 40).toISOString(),
    openPrCount: 0,
  },
  {
    id: "4",
    fullName: "acme/design-system",
    name: "design-system",
    private: false,
    syncStatus: "synced",
    enabled: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 90).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
    openPrCount: 3,
  },
];

function UiGalleryShell() {
  const { collapsed } = Route.useSearch();

  return (
    <SidebarProvider
      variant="inset"
      collapsible="icon"
      defaultCollapsed={collapsed}
      collapsed={collapsed ? true : undefined}
      persist={false}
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
          organizations={mockOrgs}
          activeSlug="acme"
          userEmail="owner@acme.test"
          userName="Ada Owner"
        />
        <SidebarInset>
          <ShellHeader orgSlug="acme" orgName="My Organization" />
          <main id="main" className="app-main">
            <Outlet />
            <ScrollToTopButton />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
