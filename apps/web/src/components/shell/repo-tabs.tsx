import { Link, useRouterState } from "@tanstack/react-router";
import { featureRepoTabs } from "#/generated/features";

export function RepoTabs(props: { orgSlug: string; repoId: string; repoName: string }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const base = `/${props.orgSlug}/repos/${props.repoId}`;
  const overviewActive = pathname === base || pathname === `${base}/`;
  const pullsBase = `${base}/pulls`;
  const pullsActive =
    pathname === pullsBase ||
    pathname.startsWith(`${pullsBase}/`) ||
    pathname.startsWith("/ui-gallery/repo-pulls");

  return (
    <nav className="gz-repo-tabs" aria-label={`${props.repoName} sections`}>
      <Link
        to="/$org/repos/$repoId"
        params={{ org: props.orgSlug, repoId: props.repoId }}
        className={overviewActive ? "gz-repo-tab active" : "gz-repo-tab"}
        activeOptions={{ exact: true }}
      >
        Overview
      </Link>
      <Link
        to="/$org/repos/$repoId/pulls"
        params={{ org: props.orgSlug, repoId: props.repoId }}
        search={{}}
        className={pullsActive ? "gz-repo-tab active" : "gz-repo-tab"}
      >
        Pull requests
      </Link>
      {featureRepoTabs.map((tab) => {
        const href = `${base}${tab.pathSuffix}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        if (tab.id === "analytics") {
          return (
            <Link
              key={tab.id}
              to="/$org/repos/$repoId/analytics"
              params={{ org: props.orgSlug, repoId: props.repoId }}
              className={active ? "gz-repo-tab active" : "gz-repo-tab"}
            >
              {tab.label}
            </Link>
          );
        }
        if (tab.id === "map") {
          return (
            <Link
              key={tab.id}
              to="/$org/repos/$repoId/map"
              params={{ org: props.orgSlug, repoId: props.repoId }}
              className={active ? "gz-repo-tab active" : "gz-repo-tab"}
            >
              {tab.label}
            </Link>
          );
        }
        if (tab.id === "modularity") {
          return (
            <Link
              key={tab.id}
              to="/$org/repos/$repoId/modularity"
              params={{ org: props.orgSlug, repoId: props.repoId }}
              className={active ? "gz-repo-tab active" : "gz-repo-tab"}
            >
              {tab.label}
            </Link>
          );
        }
        if (tab.id === "city") {
          return (
            <Link
              key={tab.id}
              to="/$org/repos/$repoId/city"
              params={{ org: props.orgSlug, repoId: props.repoId }}
              className={active ? "gz-repo-tab active" : "gz-repo-tab"}
            >
              {tab.label}
            </Link>
          );
        }
        if (tab.id === "bugs") {
          return (
            <Link
              key={tab.id}
              to="/$org/repos/$repoId/bugs"
              params={{ org: props.orgSlug, repoId: props.repoId }}
              className={active ? "gz-repo-tab active" : "gz-repo-tab"}
            >
              {tab.label}
            </Link>
          );
        }
        return (
          <span key={tab.id} className="gz-repo-tab">
            {tab.label}
          </span>
        );
      })}
    </nav>
  );
}
