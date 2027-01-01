import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { Badge } from "#/components/ui/badge";
import { ChecksBadge, PrStateBadge } from "#/components/ui/status-badge";
import {
  previewDiscussionMembers,
  previewDiscussionThreads,
  previewMarkdownComment,
  previewNotifications,
} from "#/features/github/pr-comments-preview-seed";
import { PrMemberCommentsPanel } from "#/features/github/pr-member-comments-panel";
import { MentionComposer } from "#/features/github/pr-mention-composer";
import { NotificationsBell } from "#/features/org/notifications-bell";

export const Route = createFileRoute("/ui-gallery/pr-discussion")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryPrDiscussionPage,
});

function NotificationsPreviewDemo() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  return (
    <div className="notifications-preview-demo" data-preview="notifications-bell">
      <NotificationsBell
        orgId="org_preview"
        orgSlug="acme"
        initialItems={previewNotifications}
        initialUnreadCount={previewNotifications.filter((item) => !item.readAt).length}
        preview
        forceOpen={ready}
      />
    </div>
  );
}

function UiGalleryPrDiscussionPage() {
  const [threads] = useState(previewDiscussionThreads);

  return (
    <div className="page page-stack" data-preview="pr-discussion">
      <AppPageHeader
        title="#142 Polish map and blast-radius surfaces"
        description="Member discussion for this pull request."
        breadcrumbs={[
          { label: "My Organization" },
          { label: "Repositories" },
          { label: "acme/platform" },
          { label: "#142" },
        ]}
      />

      <Panel className="settings-panel gitzmo-panel">
        <div className="button-row" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
          <PrStateBadge state="open" />
          <Badge variant="secondary">Draft</Badge>
          <ChecksBadge status="pending" />
          <span className="muted tiny author-cell" title="ada">
            ada
          </span>
        </div>
      </Panel>

      <div data-preview="pr-discussion-threads">
        <PrMemberCommentsPanel
          orgId="org_preview"
          orgSlug="acme"
          repoId="repo_platform"
          pullNumber={142}
          threads={threads}
          members={previewDiscussionMembers}
          currentUserId="user_ada"
          canComment
          onRefresh={async () => undefined}
        />
      </div>

      <Panel className="settings-panel gitzmo-panel" data-preview="mention-autocomplete">
        <div className="panel-heading">
          <div>
            <h2>Mention autocomplete</h2>
            <p className="muted tiny">Type @ to filter workspace members while composing.</p>
          </div>
        </div>
        <MentionComposer
          members={previewDiscussionMembers}
          currentUserId="user_ada"
          placeholder="Leave a comment. Type @ to mention a workspace member."
          submitLabel="Comment"
          initialValue="Can @"
          forceOpenMentions
        />
      </Panel>

      <Panel className="settings-panel gitzmo-panel" data-preview="markdown-preview">
        <div className="panel-heading">
          <div>
            <h2>Markdown preview</h2>
            <p className="muted tiny">Write and Preview work the same way as GitHub comments.</p>
          </div>
        </div>
        <MentionComposer
          members={previewDiscussionMembers}
          currentUserId="user_ada"
          placeholder="Leave a comment. Type @ to mention a workspace member."
          submitLabel="Comment"
          initialValue={previewMarkdownComment}
          initialMode="preview"
        />
      </Panel>

      <Panel className="settings-panel gitzmo-panel" data-preview="notifications-panel">
        <div className="panel-heading">
          <div>
            <h2>Mention notifications</h2>
            <p className="muted tiny">
              Mentioned members get an in-app notification from the sidebar bell.
            </p>
          </div>
        </div>
        <NotificationsPreviewDemo />
      </Panel>
    </div>
  );
}
