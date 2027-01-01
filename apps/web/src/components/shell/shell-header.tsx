import { SidebarTrigger } from "@gitzmo/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { PanelLeft } from "lucide-react";
import type { ReactNode } from "react";
import { BetaNoticeBadge } from "./beta-notice";
import { ServerTimeBadge } from "./server-time-badge";

function useRepoPageTitle(): string | null {
  return useRouterState({
    select: (state) => {
      const pathname = state.location.pathname;
      if (pathname === "/ui-gallery/repo" || pathname.startsWith("/ui-gallery/repo/")) {
        return "acme/platform";
      }
      for (const match of state.matches) {
        const data = match.loaderData as { repo?: { fullName?: string | null } | null } | undefined;
        if (data?.repo?.fullName) return data.repo.fullName;
      }
      return null;
    },
  });
}

function pageTitle(
  pathname: string,
  orgSlug: string,
  repoTitle: string | null,
): { label: string; crumb: ReactNode } {
  const base = `/${orgSlug}`;
  const isGallery = pathname.startsWith("/ui-gallery");

  if (isGallery) {
    if (pathname === "/ui-gallery/repo" || pathname.startsWith("/ui-gallery/repo/")) {
      const label = repoTitle ?? "Repository";
      return {
        label,
        crumb: (
          <Link
            to="/ui-gallery/repos"
            search={{ collapsed: false }}
            className="gz-breadcrumb-link gz-topbar-title"
          >
            {label}
          </Link>
        ),
      };
    }
    const galleryTitles: Array<{ match: string; label: string; to: string }> = [
      {
        match: "/ui-gallery/workspace-pulls",
        label: "Pull requests",
        to: "/ui-gallery/workspace-pulls",
      },
      { match: "/ui-gallery/workspace-bugs", label: "Bugs", to: "/ui-gallery/workspace-bugs" },
      {
        match: "/ui-gallery/workspace-reviews",
        label: "Reviews",
        to: "/ui-gallery/workspace-reviews",
      },
      {
        match: "/ui-gallery/workspace-health",
        label: "Code health",
        to: "/ui-gallery/workspace-health",
      },
      {
        match: "/ui-gallery/workspace-people",
        label: "People",
        to: "/ui-gallery/workspace-people",
      },
      { match: "/ui-gallery/overview", label: "Overview", to: "/ui-gallery/overview" },
    ];
    for (const page of galleryTitles) {
      if (pathname === page.match || pathname.startsWith(`${page.match}/`)) {
        return {
          label: page.label,
          crumb: (
            <Link
              to={page.to as "/ui-gallery/overview"}
              search={{ collapsed: false, customize: false }}
              className="gz-breadcrumb-link gz-topbar-title"
            >
              {page.label}
            </Link>
          ),
        };
      }
    }
    return {
      label: "Repositories",
      crumb: (
        <Link
          to="/ui-gallery/repos"
          search={{ collapsed: false }}
          className="gz-breadcrumb-link gz-topbar-title"
        >
          Repositories
        </Link>
      ),
    };
  }

  if (pathname === base || pathname === `${base}/`) {
    return {
      label: "Overview",
      crumb: (
        <Link to="/$org" params={{ org: orgSlug }} className="gz-breadcrumb-link gz-topbar-title">
          Overview
        </Link>
      ),
    };
  }
  if (pathname.startsWith(`${base}/repos`)) {
    const isList = pathname === `${base}/repos` || pathname === `${base}/repos/`;
    const label = isList ? "Repositories" : (repoTitle ?? "Repository");
    return {
      label,
      crumb: (
        <Link
          to="/$org/repos"
          params={{ org: orgSlug }}
          className="gz-breadcrumb-link gz-topbar-title"
        >
          {label}
        </Link>
      ),
    };
  }
  if (pathname.startsWith(`${base}/settings/ai`)) {
    return {
      label: "AI",
      crumb: (
        <Link
          to="/$org/settings/ai"
          params={{ org: orgSlug }}
          className="gz-breadcrumb-link gz-topbar-title"
        >
          AI
        </Link>
      ),
    };
  }
  if (pathname.startsWith(`${base}/settings/connections`)) {
    return {
      label: "Connections",
      crumb: (
        <Link
          to="/$org/settings/connections"
          params={{ org: orgSlug }}
          search={{}}
          className="gz-breadcrumb-link gz-topbar-title"
        >
          Connections
        </Link>
      ),
    };
  }
  if (pathname.startsWith(`${base}/settings/members`)) {
    return {
      label: "Members",
      crumb: (
        <Link
          to="/$org/settings/members"
          params={{ org: orgSlug }}
          className="gz-breadcrumb-link gz-topbar-title"
        >
          Members
        </Link>
      ),
    };
  }
  if (pathname.startsWith(`${base}/settings`)) {
    return {
      label: "Settings",
      crumb: (
        <Link
          to="/$org/settings/general"
          params={{ org: orgSlug }}
          className="gz-breadcrumb-link gz-topbar-title"
        >
          Settings
        </Link>
      ),
    };
  }

  const titledPages: Array<{ match: string; label: string; to: string }> = [
    { match: `${base}/pulls`, label: "Pull requests", to: "/$org/pulls" },
    { match: `${base}/bugs`, label: "Bugs", to: "/$org/bugs" },
    { match: `${base}/reviews`, label: "Reviews", to: "/$org/reviews" },
    { match: `${base}/health`, label: "Code health", to: "/$org/health" },
    { match: `${base}/people`, label: "People", to: "/$org/people" },
    { match: `${base}/analytics`, label: "Analytics", to: "/$org/analytics" },
    { match: `${base}/timeline`, label: "Timeline", to: "/$org/timeline" },
    { match: `${base}/inbox`, label: "Inbox", to: "/$org" },
  ];
  for (const page of titledPages) {
    if (pathname === page.match || pathname.startsWith(`${page.match}/`)) {
      return {
        label: page.label,
        crumb: (
          <Link
            to={page.to as "/$org"}
            params={{ org: orgSlug }}
            search={{} as never}
            className="gz-breadcrumb-link gz-topbar-title"
          >
            {page.label}
          </Link>
        ),
      };
    }
  }

  return {
    label: "Workspace",
    crumb: (
      <Link to="/$org" params={{ org: orgSlug }} className="gz-breadcrumb-link gz-topbar-title">
        Workspace
      </Link>
    ),
  };
}

export function ShellHeader(props: { orgSlug: string; orgName: string; betaNotice?: boolean }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const repoTitle = useRepoPageTitle();
  const page = pageTitle(pathname, props.orgSlug, repoTitle);

  return (
    <header className="gz-topbar">
      <div className="gz-topbar-left">
        <SidebarTrigger className="gz-sidebar-trigger">
          <PanelLeft size={16} aria-hidden="true" />
        </SidebarTrigger>
        <span className="gz-topbar-separator" aria-hidden="true" />
        <nav className="gz-topbar-breadcrumb" aria-label="Breadcrumb">
          {page.crumb}
        </nav>
      </div>
      <div className="gz-topbar-right">
        {props.betaNotice ? <BetaNoticeBadge /> : null}
        <ServerTimeBadge />
      </div>
    </header>
  );
}
