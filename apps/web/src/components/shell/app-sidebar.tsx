import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarItem,
  useSidebar,
} from "@gitzmo/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { BookMarked, Home, Settings, X } from "lucide-react";
import { useEffect } from "react";
import { OrgSwitcher } from "#/features/org/org-switcher";
import { UserMenu } from "./user-menu";

type Org = { id: string; name: string; slug: string };

export function AppSidebar(props: {
  organizations: Org[];
  activeSlug: string;
  userEmail: string;
  userName?: string | null;
  version?: string;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { setMobileOpen, collapsed } = useSidebar();

  // Close the mobile drawer after client navigations.
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the navigation signal
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, setMobileOpen]);

  const isGallery = pathname.startsWith("/ui-gallery");
  const overviewActive =
    pathname === `/${props.activeSlug}` || pathname === `/${props.activeSlug}/`;
  const reposActive =
    pathname.startsWith(`/${props.activeSlug}/repos`) ||
    pathname.startsWith("/ui-gallery/repos") ||
    pathname.startsWith("/ui-gallery/repo");
  const settingsActive = pathname.startsWith(`/${props.activeSlug}/settings`);

  return (
    <Sidebar id="app-sidebar" aria-label="Workspace" variant="inset" collapsible="icon">
      <SidebarHeader>
        <div className="gz-sidebar-header-row">
          <OrgSwitcher organizations={props.organizations} activeSlug={props.activeSlug} />
          <button
            type="button"
            className="gz-icon-button gz-mobile-only gz-sidebar-close"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup label="Home">
          <nav aria-label="Organization">
            <SidebarItem
              label="Overview"
              icon={<Home size={16} aria-hidden="true" />}
              active={overviewActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/repos"
                    search={{ collapsed: false }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                ) : (
                  <Link
                    to="/$org"
                    params={{ org: props.activeSlug }}
                    className={className}
                    activeOptions={{ exact: true }}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                )
              }
            />
            <SidebarItem
              label="Repositories"
              icon={<BookMarked size={16} aria-hidden="true" />}
              active={reposActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/repos"
                    search={{ collapsed: false }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                ) : (
                  <Link
                    to="/$org/repos"
                    params={{ org: props.activeSlug }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                )
              }
            />
          </nav>
        </SidebarGroup>
        <SidebarGroup label="Settings">
          <nav aria-label="Settings">
            <SidebarItem
              label="Settings"
              icon={<Settings size={16} aria-hidden="true" />}
              active={settingsActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/repo"
                    search={{ collapsed: false }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                ) : (
                  <Link
                    to="/$org/settings/general"
                    params={{ org: props.activeSlug }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                )
              }
            />
          </nav>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <UserMenu email={props.userEmail} name={props.userName} />
        {!collapsed ? (
          <p className="gz-sidebar-version">Version {props.version ?? "0.1.0"}</p>
        ) : null}
      </SidebarFooter>
    </Sidebar>
  );
}
