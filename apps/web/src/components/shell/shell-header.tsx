import { SidebarTrigger } from "@gitzmo/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { PanelLeft } from "lucide-react";
import type { ReactNode } from "react";
import { BetaNoticeBadge } from "./beta-notice";
import { ServerTimeBadge } from "./server-time-badge";
import { resolveShellPageTitle } from "./shell-page-title";
import { UpdateAvailableBadge } from "./update-available-badge";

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

function pageCrumb(pathname: string, orgSlug: string, label: string): ReactNode {
  const isGallery = pathname.startsWith("/ui-gallery");
  if (isGallery) {
    const galleryTo =
      pathname.startsWith("/ui-gallery/workspace-") || pathname.startsWith("/ui-gallery/overview")
        ? pathname.split("?")[0]
        : pathname.startsWith("/ui-gallery/repo")
          ? "/ui-gallery/repo"
          : "/ui-gallery/repos";
    const search =
      galleryTo === "/ui-gallery/overview"
        ? ({ collapsed: false, customize: false } as const)
        : ({ collapsed: false } as const);
    return (
      <Link
        to={(galleryTo || "/ui-gallery/repos") as "/ui-gallery/repos"}
        search={search as never}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }

  const base = `/${orgSlug}`;
  if (pathname === base || pathname === `${base}/`) {
    return (
      <Link to="/$org" params={{ org: orgSlug }} className="gz-breadcrumb-link gz-topbar-title">
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/repos`)) {
    return (
      <Link
        to="/$org/repos"
        params={{ org: orgSlug }}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/settings/ai`)) {
    return (
      <Link
        to="/$org/settings/ai"
        params={{ org: orgSlug }}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/settings/connections`)) {
    return (
      <Link
        to="/$org/settings/connections"
        params={{ org: orgSlug }}
        search={{}}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/settings/members`)) {
    return (
      <Link
        to="/$org/settings/members"
        params={{ org: orgSlug }}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/settings/updates`)) {
    return (
      <Link
        to="/$org/settings/updates"
        params={{ org: orgSlug }}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/settings/database`)) {
    return (
      <Link
        to="/$org/settings/database"
        params={{ org: orgSlug }}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/settings`)) {
    return (
      <Link
        to="/$org/settings/general"
        params={{ org: orgSlug }}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/pulls`)) {
    return (
      <Link
        to="/$org/pulls"
        params={{ org: orgSlug }}
        search={{}}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/bugs`)) {
    return (
      <Link
        to="/$org/bugs"
        params={{ org: orgSlug }}
        search={{}}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/reviews`)) {
    return (
      <Link
        to="/$org/reviews"
        params={{ org: orgSlug }}
        search={{}}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/health`)) {
    return (
      <Link
        to="/$org/health"
        params={{ org: orgSlug }}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/people`)) {
    return (
      <Link
        to="/$org/people"
        params={{ org: orgSlug }}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/analytics`)) {
    return (
      <Link
        to="/$org/analytics"
        params={{ org: orgSlug }}
        search={{}}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  if (pathname.startsWith(`${base}/timeline`)) {
    return (
      <Link
        to="/$org/timeline"
        params={{ org: orgSlug }}
        search={{}}
        className="gz-breadcrumb-link gz-topbar-title"
      >
        {label}
      </Link>
    );
  }
  return (
    <Link to="/$org" params={{ org: orgSlug }} className="gz-breadcrumb-link gz-topbar-title">
      {label}
    </Link>
  );
}

export function ShellHeader(props: {
  orgSlug: string;
  orgId?: string;
  orgName: string;
  betaNotice?: boolean;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const repoTitle = useRepoPageTitle();
  const { label } = resolveShellPageTitle(pathname, props.orgSlug, repoTitle);

  return (
    <header className="gz-topbar">
      <div className="gz-topbar-left">
        <SidebarTrigger className="gz-sidebar-trigger">
          <PanelLeft size={16} aria-hidden="true" />
        </SidebarTrigger>
        <span className="gz-topbar-separator" aria-hidden="true" />
        <nav className="gz-topbar-breadcrumb" aria-label="Breadcrumb">
          {pageCrumb(pathname, props.orgSlug, label)}
        </nav>
      </div>
      <div className="gz-topbar-right">
        {props.orgId ? <UpdateAvailableBadge orgId={props.orgId} orgSlug={props.orgSlug} /> : null}
        {props.betaNotice ? <BetaNoticeBadge /> : null}
        <ServerTimeBadge />
      </div>
    </header>
  );
}
