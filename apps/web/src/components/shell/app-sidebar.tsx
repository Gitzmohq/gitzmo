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
import {
  Activity,
  BookMarked,
  Bug,
  GitMerge,
  GitPullRequest,
  HeartPulse,
  Home,
  Inbox,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useEffect } from "react";
import { OrgSwitcher } from "#/features/org/org-switcher";
import { featureNav, hasBugDetection } from "#/generated/features";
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
    pathname === `/${props.activeSlug}` ||
    pathname === `/${props.activeSlug}/` ||
    pathname.startsWith("/ui-gallery/overview");
  const pullsActive =
    pathname.startsWith(`/${props.activeSlug}/pulls`) ||
    pathname.startsWith("/ui-gallery/workspace-pulls");
  const inboxActive =
    pathname.startsWith(`/${props.activeSlug}/inbox`) || pathname.startsWith("/ui-gallery/inbox");
  const bugsActive =
    pathname.startsWith(`/${props.activeSlug}/bugs`) ||
    pathname.startsWith("/ui-gallery/workspace-bugs");
  const healthActive =
    pathname.startsWith(`/${props.activeSlug}/health`) ||
    pathname.startsWith("/ui-gallery/workspace-health");
  const peopleActive =
    pathname.startsWith(`/${props.activeSlug}/people`) ||
    pathname.startsWith("/ui-gallery/workspace-people");
  const reviewsActive =
    pathname.startsWith(`/${props.activeSlug}/reviews`) ||
    pathname.startsWith("/ui-gallery/workspace-reviews");
  const reposActive =
    pathname.startsWith(`/${props.activeSlug}/repos`) ||
    pathname.startsWith("/ui-gallery/repos") ||
    pathname.startsWith("/ui-gallery/repo") ||
    pathname.startsWith("/ui-gallery/map") ||
    pathname.startsWith("/ui-gallery/modularity") ||
    pathname.startsWith("/ui-gallery/city") ||
    pathname.startsWith("/ui-gallery/impact") ||
    pathname.startsWith("/ui-gallery/explain");
  const settingsActive =
    pathname.startsWith(`/${props.activeSlug}/settings`) ||
    pathname.startsWith("/ui-gallery/mcp-settings");
  const insights = featureNav.filter((item) => item.group === "insights");
  const analyticsEnabled = insights.some((item) => item.id === "analytics");
  const timelineEnabled = insights.some((item) => item.id === "timeline");

  return (
    <Sidebar id="app-sidebar" aria-label="Workspace" variant="inset" collapsible="icon">
      <SidebarHeader>
        <div className="gz-sidebar-header-row">
          <OrgSwitcher
            organizations={props.organizations}
            activeSlug={props.activeSlug}
            notificationsPreview={isGallery}
          />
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
        <SidebarGroup label="Overview">
          <nav aria-label="Overview">
            <SidebarItem
              label="Overview"
              icon={<Home size={16} aria-hidden="true" />}
              active={overviewActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/overview"
                    search={{ collapsed: false, customize: false }}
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
          </nav>
        </SidebarGroup>

        <SidebarGroup label="Work">
          <nav aria-label="Work">
            <SidebarItem
              label="Pull requests"
              icon={<GitPullRequest size={16} aria-hidden="true" />}
              active={pullsActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/workspace-pulls"
                    search={{ collapsed: false }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                ) : (
                  <Link
                    to="/$org/pulls"
                    params={{ org: props.activeSlug }}
                    search={{}}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                )
              }
            />
            <SidebarItem
              label="Inbox"
              icon={<Inbox size={16} aria-hidden="true" />}
              active={inboxActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/inbox"
                    search={{ collapsed: false, filter: "all" }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                ) : (
                  <Link
                    to="/$org/inbox"
                    params={{ org: props.activeSlug }}
                    search={{ filter: "all" }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                )
              }
            />
            {hasBugDetection ? (
              <SidebarItem
                label="Bugs"
                icon={<Bug size={16} aria-hidden="true" />}
                active={bugsActive}
                renderLink={({ className, children, ...rest }) =>
                  isGallery ? (
                    <Link
                      to="/ui-gallery/workspace-bugs"
                      search={{ collapsed: false }}
                      className={className}
                      onClick={() => setMobileOpen(false)}
                      {...rest}
                    >
                      {children}
                    </Link>
                  ) : (
                    <Link
                      to="/$org/bugs"
                      params={{ org: props.activeSlug }}
                      search={{}}
                      className={className}
                      onClick={() => setMobileOpen(false)}
                      {...rest}
                    >
                      {children}
                    </Link>
                  )
                }
              />
            ) : null}
          </nav>
        </SidebarGroup>

        <SidebarGroup label="Insights">
          <nav aria-label="Insights">
            {analyticsEnabled ? (
              <SidebarItem
                label="Analytics"
                icon={<Activity size={16} aria-hidden="true" />}
                active={
                  pathname.startsWith(`/${props.activeSlug}/analytics`) ||
                  pathname.startsWith("/ui-gallery/analytics")
                }
                renderLink={({ className, children, ...rest }) =>
                  isGallery ? (
                    <Link
                      to="/ui-gallery/analytics"
                      search={{ collapsed: false }}
                      className={className}
                      onClick={() => setMobileOpen(false)}
                      {...rest}
                    >
                      {children}
                    </Link>
                  ) : (
                    <Link
                      to="/$org/analytics"
                      params={{ org: props.activeSlug }}
                      search={{}}
                      className={className}
                      onClick={() => setMobileOpen(false)}
                      {...rest}
                    >
                      {children}
                    </Link>
                  )
                }
              />
            ) : null}
            <SidebarItem
              label="Code health"
              icon={<HeartPulse size={16} aria-hidden="true" />}
              active={healthActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/workspace-health"
                    search={{ collapsed: false }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                ) : (
                  <Link
                    to="/$org/health"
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
            {timelineEnabled ? (
              <SidebarItem
                label="Timeline"
                icon={<GitMerge size={16} aria-hidden="true" />}
                active={pathname.startsWith(`/${props.activeSlug}/timeline`)}
                renderLink={({ className, children, ...rest }) => (
                  <Link
                    to="/$org/timeline"
                    params={{ org: props.activeSlug }}
                    search={{}}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                )}
              />
            ) : null}
            <SidebarItem
              label="People"
              icon={<Users size={16} aria-hidden="true" />}
              active={peopleActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/workspace-people"
                    search={{ collapsed: false }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                ) : (
                  <Link
                    to="/$org/people"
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
            <SidebarItem
              label="Reviews"
              icon={<Sparkles size={16} aria-hidden="true" />}
              active={reviewsActive}
              renderLink={({ className, children, ...rest }) =>
                isGallery ? (
                  <Link
                    to="/ui-gallery/workspace-reviews"
                    search={{ collapsed: false }}
                    className={className}
                    onClick={() => setMobileOpen(false)}
                    {...rest}
                  >
                    {children}
                  </Link>
                ) : (
                  <Link
                    to="/$org/reviews"
                    params={{ org: props.activeSlug }}
                    search={{}}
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

        <SidebarGroup label="Repositories">
          <nav aria-label="Repositories">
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
                    to="/ui-gallery/mcp-settings"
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
