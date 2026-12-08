import { Panel, SidebarInset, SidebarProvider } from "@gitzmo/ui";
import { createFileRoute, notFound } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { AppSidebar } from "#/components/shell/app-sidebar";
import { ShellHeader } from "#/components/shell/shell-header";
import { PullRequestsPanel } from "#/features/github/pull-requests-panel";
import { ReposList } from "#/features/github/repos-list";
import { ThemeSelector } from "#/features/settings/theme-selector";

export const Route = createFileRoute("/ui-gallery")({
  beforeLoad: () => {
    // Design preview for local/CI screenshots; disabled in production unless explicitly enabled.
    const enabled = process.env.GITZMO_UI_PREVIEW === "1" || process.env.NODE_ENV !== "production";
    if (!enabled) throw notFound();
  },
  component: UiGalleryPage,
});

const mockOrgs = [
  { id: "org_1", name: "My Organization", slug: "acme" },
  { id: "org_2", name: "Gitzmo Labs", slug: "gitzmo-labs" },
];

const mockRepos = [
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

function AiGatingPreview() {
  const helpId = "ai-enable-help-preview";
  return (
    <form className="stack-form" onSubmit={(event) => event.preventDefault()}>
      <h2>AI review</h2>
      <p className="muted tiny">Per-repository enablement, ignore globs, and strictness.</p>
      <label className="field checkbox-field" htmlFor="review-enabled-preview">
        <input
          id="review-enabled-preview"
          type="checkbox"
          checked={false}
          disabled
          aria-describedby={helpId}
          readOnly
        />
        <span>Enable AI reviews on this repository</span>
      </label>
      <p id={helpId} className="muted tiny ai-enable-help">
        Add and test an AI key to enable reviews.{" "}
        <a className="text-button" href="/ui-gallery#settings-preview">
          Open AI settings
        </a>
      </p>
      <label className="field checkbox-field" htmlFor="review-drafts-preview">
        <input id="review-drafts-preview" type="checkbox" disabled readOnly />
        <span>Review draft pull requests</span>
      </label>
    </form>
  );
}

function UiGalleryPage() {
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
            <div className="page page-stack" style={{ gap: "2rem", paddingBottom: "3rem" }}>
              <section id="shell-preview" className="page-stack">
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
                />
                <ReposList
                  orgSlug="acme"
                  repos={mockRepos}
                  forceView="grid"
                  headingActions={
                    <button type="button" className="sdk-button">
                      + Connect repository
                    </button>
                  }
                />
              </section>

              <section id="ai-gating-preview" className="page-stack">
                <AppPageHeader
                  title="acme/platform"
                  description="AI review gating preview."
                  breadcrumbs={[
                    { label: "Acme", to: "/ui-gallery" },
                    { label: "Repositories", to: "/ui-gallery" },
                    { label: "acme/platform" },
                  ]}
                />
                <Panel className="settings-panel gitzmo-panel">
                  <AiGatingPreview />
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
