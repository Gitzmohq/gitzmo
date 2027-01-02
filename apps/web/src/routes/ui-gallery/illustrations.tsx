import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { AuthArt, EmptyState, type IllustrationName } from "#/components/illustrations";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { DefaultErrorComponent } from "#/components/shell/default-error";
import { DefaultNotFoundComponent } from "#/components/shell/default-not-found";

export const Route = createFileRoute("/ui-gallery/illustrations")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
    theme: search.theme === "dark" || search.theme === "light" ? search.theme : undefined,
    view:
      search.view === "auth" ||
      search.view === "error" ||
      search.view === "not-found" ||
      search.view === "empty"
        ? search.view
        : "empty",
  }),
  component: UiGalleryIllustrationsPage,
});

const EMPTY_SAMPLES: {
  name: IllustrationName;
  title: string;
  description: string;
}[] = [
  {
    name: "repos",
    title: "No repositories yet",
    description: "Connect GitHub to import the repos this workspace should track.",
  },
  {
    name: "inbox",
    title: "Inbox zero",
    description: "No notifications yet. Mentions and review updates will land here.",
  },
  {
    name: "chart",
    title: "Severity breakdown",
    description: "Severity breakdown appears when AI reviews report findings.",
  },
  {
    name: "pulls",
    title: "No pull requests",
    description: "No pull requests match these filters.",
  },
  {
    name: "bugs",
    title: "No bugs yet",
    description: "Run a scan from a repository bugs page.",
  },
  {
    name: "reviews",
    title: "No AI reviews yet",
    description: "Reviews appear after the bot finishes a pull request.",
  },
  {
    name: "search",
    title: "No matches",
    description: "No repositories match this filter.",
  },
  {
    name: "members",
    title: "No pending invitations",
    description: "Invite teammates with their work email.",
  },
  {
    name: "offline",
    title: "Reconnecting",
    description: "Gitzmo lost the updates channel and is trying again.",
  },
  {
    name: "indexing",
    title: "Indexing in progress",
    description: "This page will refresh when the job finishes.",
  },
  {
    name: "success",
    title: "Invitation sent",
    description: "They can create an account with the invited email.",
  },
  {
    name: "forbidden",
    title: "Access denied",
    description: "You need a different role to open this settings page.",
  },
];

function UiGalleryIllustrationsPage() {
  const { theme, view } = Route.useSearch();

  useEffect(() => {
    if (!theme) return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  if (view === "error") {
    return (
      <DefaultErrorComponent
        error={new Error("Cannot read properties of undefined (reading 'state')")}
        reset={() => {
          window.location.assign("/ui-gallery/illustrations?view=empty");
        }}
      />
    );
  }

  if (view === "not-found") {
    return <DefaultNotFoundComponent />;
  }

  if (view === "auth") {
    return (
      <div className="page page-stack" data-preview="illustrations-auth">
        <AppPageHeader
          title="Auth illustration"
          description="Sign-in aside art in the shared Gitzmo line style."
          breadcrumbs={[{ label: "UI gallery" }, { label: "Illustrations" }]}
        />
        <Panel className="settings-panel">
          <div className="auth-aside-art" style={{ maxWidth: 420 }}>
            <AuthArt />
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="page page-stack" data-preview="illustrations-empty">
      <AppPageHeader
        title="Illustrations"
        description="Empty, feedback, and auth art for light and dark themes."
        breadcrumbs={[{ label: "UI gallery" }, { label: "Illustrations" }]}
      />
      <p className="muted tiny">
        Also open{" "}
        <Link
          to="/ui-gallery/illustrations"
          search={{ view: "auth", collapsed: false, theme: undefined }}
        >
          auth
        </Link>
        ,{" "}
        <Link
          to="/ui-gallery/illustrations"
          search={{ view: "error", collapsed: false, theme: undefined }}
        >
          error
        </Link>
        , and{" "}
        <Link
          to="/ui-gallery/illustrations"
          search={{ view: "not-found", collapsed: false, theme: undefined }}
        >
          not found
        </Link>
        .
      </p>
      <div
        style={{
          display: "grid",
          gap: "1rem",
          gridTemplateColumns: "repeat(auto-fill, minmax(16rem, 1fr))",
        }}
      >
        {EMPTY_SAMPLES.map((sample) => (
          <Panel key={sample.name} className="settings-panel gitzmo-panel">
            <EmptyState
              illustration={sample.name}
              title={sample.title}
              description={sample.description}
              size={sample.name === "chart" ? "sm" : "md"}
              animate={sample.name === "indexing"}
            />
          </Panel>
        ))}
      </div>
    </div>
  );
}
