import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { OrgSwitcher } from "#/features/org/org-switcher";
import { SignOutButton } from "#/features/org/sign-out-button";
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
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Workspace">
        <div className="sidebar-brand">
          <img src="/brand/gitzmo-teal.svg" alt="" width={28} height={28} />
          <span>Gitzmo</span>
        </div>
        <OrgSwitcher organizations={organizations} activeSlug={organization.slug} />
        <nav aria-label="Organization">
          <Link
            to="/$org/settings/connections"
            params={{ org: organization.slug }}
            search={{}}
            className="nav-link"
            activeProps={{ "aria-current": "page" }}
          >
            Connections
          </Link>
          <Link
            to="/$org/settings/general"
            params={{ org: organization.slug }}
            className="nav-link"
            activeProps={{ "aria-current": "page" }}
          >
            General
          </Link>
          <Link
            to="/$org/settings/members"
            params={{ org: organization.slug }}
            className="nav-link"
            activeProps={{ "aria-current": "page" }}
          >
            Members
          </Link>
        </nav>
        <div className="sidebar-footer">
          <p className="muted tiny">{session.user.email}</p>
          <SignOutButton />
        </div>
      </aside>
      <main id="main" className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
