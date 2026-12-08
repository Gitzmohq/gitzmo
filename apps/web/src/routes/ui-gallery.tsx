import { Panel, SidebarInset, SidebarProvider } from "@gitzmo/ui";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { PullRequestsPanel } from "#/features/github/pull-requests-panel";
import { ReposList, ReposViewToggle } from "#/features/github/repos-list";
import { ThemeSelector } from "#/features/settings/theme-selector";

export const Route = createFileRoute("/ui-gallery")({
  beforeLoad: () => {
    // Design preview for local/CI screenshots; disabled in production unless explicitly enabled.
    const enabled = process.env.GITZMO_UI_PREVIEW === "1" || process.env.NODE_ENV !== "production";
    if (!enabled) throw notFound();
  },
  component: UiGalleryPage,
});

const mockRepos = [
  {
    id: "1",
    fullName: "acme/platform",
    private: true,
    syncStatus: "synced",
    enabled: true,
  },
  {
    id: "2",
    fullName: "acme/docs",
    private: false,
    syncStatus: "syncing",
    enabled: true,
  },
  {
    id: "3",
    fullName: "acme/legacy-api",
    private: true,
    syncStatus: "error",
    enabled: false,
  },
];

const mockPullRequests = [
  {
    id: "pr1",
    number: 128,
    title: "Improve repository table density and status badges",
    state: "open",
    authorLogin: "maya-chen",
    checksStatus: "success",
    htmlUrl: "https://github.com/acme/platform/pull/128",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "pr2",
    number: 127,
    title: "Wire GitHub check_run status into synced pull requests",
    state: "merged",
    authorLogin: "julian-ortiz",
    checksStatus: "unknown",
    htmlUrl: "https://github.com/acme/platform/pull/127",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "pr3",
    number: 119,
    title: "Draft: experimental review summary prompt",
    state: "open",
    authorLogin: "very-long-github-username-example",
    checksStatus: "pending",
    htmlUrl: "https://github.com/acme/platform/pull/119",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "pr4",
    number: 110,
    title: "Fix webhook signature verification edge case",
    state: "closed",
    authorLogin: "sam",
    checksStatus: "failure",
    htmlUrl: null,
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 9).toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function UiGalleryPage() {
  return (
    <SidebarProvider>
      <div className="app-shell" style={{ gridTemplateColumns: "1fr" }}>
        <SidebarInset>
          <main id="main" className="app-main">
            <div className="page page-stack" style={{ gap: "2rem", paddingBottom: "3rem" }}>
              <section id="overview-preview" className="page-stack">
                <AppPageHeader
                  title="Overview"
                  description="Workspace dashboard for Acme."
                  breadcrumbs={[{ label: "Acme", to: "/ui-gallery" }, { label: "Overview" }]}
                />
                <ul className="gz-stat-row">
                  <li>
                    <Panel className="gz-stat">
                      <p className="muted tiny">Installations</p>
                      <p className="gz-stat-value">2</p>
                    </Panel>
                  </li>
                  <li>
                    <Panel className="gz-stat">
                      <p className="muted tiny">Repositories</p>
                      <p className="gz-stat-value">12</p>
                    </Panel>
                  </li>
                  <li>
                    <Panel className="gz-stat">
                      <p className="muted tiny">Enabled</p>
                      <p className="gz-stat-value">9</p>
                    </Panel>
                  </li>
                </ul>
              </section>

              <section id="repos-preview" className="page-stack">
                <AppPageHeader
                  title="Repositories"
                  description="Repositories synced from connected GitHub installations."
                  breadcrumbs={[{ label: "Acme", to: "/ui-gallery" }, { label: "Repositories" }]}
                  actions={<ReposViewToggle />}
                />
                <Panel className="settings-panel">
                  <ReposList orgSlug="acme" repos={mockRepos} />
                </Panel>
              </section>

              <section id="prs-preview" className="page-stack">
                <AppPageHeader
                  title="acme/platform"
                  description="Pull requests synced from GitHub."
                  breadcrumbs={[
                    { label: "Acme", to: "/ui-gallery" },
                    { label: "Repositories", to: "/ui-gallery" },
                    { label: "acme/platform" },
                  ]}
                />
                <PullRequestsPanel repoName="acme/platform" pullRequests={mockPullRequests} />
              </section>

              <section id="settings-preview" className="page-stack">
                <AppPageHeader
                  title="General"
                  description="Organization name, identity, and appearance."
                  breadcrumbs={[
                    { label: "Acme", to: "/ui-gallery" },
                    { label: "Settings", to: "/ui-gallery" },
                    { label: "General" },
                  ]}
                />
                <Panel className="settings-panel">
                  <ThemeSelector />
                </Panel>
              </section>
            </div>
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
