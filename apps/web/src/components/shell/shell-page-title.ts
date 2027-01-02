export type ShellPageTitle = {
  label: string;
};

const GALLERY_TITLES: Array<{ match: string; label: string }> = [
  { match: "/ui-gallery/workspace-pulls", label: "Pull requests" },
  { match: "/ui-gallery/workspace-bugs", label: "Bugs" },
  { match: "/ui-gallery/workspace-reviews", label: "Reviews" },
  { match: "/ui-gallery/workspace-health", label: "Code health" },
  { match: "/ui-gallery/workspace-people", label: "People" },
  { match: "/ui-gallery/analytics", label: "Analytics" },
  { match: "/ui-gallery/repo-analytics", label: "Analytics" },
  { match: "/ui-gallery/inbox", label: "Inbox" },
  { match: "/ui-gallery/overview", label: "Overview" },
  { match: "/ui-gallery/mcp-settings", label: "Settings" },
  { match: "/ui-gallery/general", label: "Settings" },
  { match: "/ui-gallery/repo-pulls", label: "Pull requests" },
];

const ORG_TITLES: Array<{ suffix: string; label: string }> = [
  { suffix: "/pulls", label: "Pull requests" },
  { suffix: "/bugs", label: "Bugs" },
  { suffix: "/reviews", label: "Reviews" },
  { suffix: "/health", label: "Code health" },
  { suffix: "/people", label: "People" },
  { suffix: "/analytics", label: "Analytics" },
  { suffix: "/timeline", label: "Timeline" },
  { suffix: "/inbox", label: "Inbox" },
  { suffix: "/settings/ai", label: "AI" },
  { suffix: "/settings/connections", label: "Connections" },
  { suffix: "/settings/members", label: "Members" },
  { suffix: "/settings/mcp", label: "MCP" },
  { suffix: "/settings/updates", label: "Updates" },
  { suffix: "/settings/general", label: "Settings" },
  { suffix: "/settings", label: "Settings" },
];

function matchesPath(pathname: string, match: string): boolean {
  return pathname === match || pathname.startsWith(`${match}/`);
}

/** Resolve the shell topbar title for the current pathname. */
export function resolveShellPageTitle(
  pathname: string,
  orgSlug: string,
  repoTitle: string | null,
): ShellPageTitle {
  if (pathname.startsWith("/ui-gallery")) {
    if (pathname === "/ui-gallery/repo" || pathname.startsWith("/ui-gallery/repo/")) {
      return { label: repoTitle ?? "Repository" };
    }
    for (const page of GALLERY_TITLES) {
      if (matchesPath(pathname, page.match)) return { label: page.label };
    }
    return { label: "Repositories" };
  }

  const base = `/${orgSlug}`;
  if (pathname === base || pathname === `${base}/`) {
    return { label: "Overview" };
  }
  if (matchesPath(pathname, `${base}/repos`)) {
    const isList = pathname === `${base}/repos` || pathname === `${base}/repos/`;
    return { label: isList ? "Repositories" : (repoTitle ?? "Repository") };
  }
  for (const page of ORG_TITLES) {
    if (matchesPath(pathname, `${base}${page.suffix}`)) {
      return { label: page.label };
    }
  }
  return { label: "Workspace" };
}
