import { Panel } from "@gitzmo/ui";
import { Pencil, Reply, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { EmptyState } from "#/components/illustrations";
import { RelativeTime } from "#/components/ui/relative-time";
import { CommentMarkdown } from "#/features/github/pr-comment-markdown";
import { MemberAvatar, MentionComposer } from "#/features/github/pr-mention-composer";
import { toDate } from "#/lib/format";
import {
  createPrThreadComment,
  deletePrThreadComment,
  type PrThreadCommentView,
  type PrThreadView,
  updatePrThreadComment,
} from "#/lib/pr-comments.functions";
import type { MentionableMember } from "#/lib/pr-mentions";
import { cn } from "#/lib/utils";

function wasEdited(createdAt: Date | string, updatedAt: Date | string) {
  const created = toDate(createdAt)?.getTime() ?? 0;
  const updated = toDate(updatedAt)?.getTime() ?? 0;
  return Math.abs(updated - created) > 1000;
}

function CommentCard(props: {
  comment: PrThreadCommentView;
  members: MentionableMember[];
  currentUserId: string;
  canComment: boolean;
  orgId: string;
  orgSlug: string;
  repoId: string;
  pullNumber: number;
  onChanged: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [pending, startTransition] = useTransition();
  const deleted = Boolean(props.comment.deletedAt);

  return (
    <article className="pr-comment" id={`comment-${props.comment.id}`}>
      <MemberAvatar name={props.comment.author.name} image={props.comment.author.image} />
      <div className="pr-comment-main">
        <header className="pr-comment-header">
          <div className="pr-comment-author">
            <span className="pr-comment-author-name">{props.comment.author.name}</span>
            <RelativeTime value={props.comment.createdAt} className="muted tiny" />
            {wasEdited(props.comment.createdAt, props.comment.updatedAt) && !deleted ? (
              <span className="muted tiny">Edited</span>
            ) : null}
          </div>
          {!deleted && (props.comment.canEdit || props.comment.canDelete) ? (
            <div className="pr-comment-actions">
              {props.comment.canEdit ? (
                <button
                  type="button"
                  className="pr-comment-action"
                  disabled={pending}
                  onClick={() => {
                    setEditing((value) => !value);
                    setReplying(false);
                  }}
                >
                  <Pencil size={14} aria-hidden="true" />
                  Edit
                </button>
              ) : null}
              {props.comment.canDelete ? (
                <button
                  type="button"
                  className="pr-comment-action is-danger"
                  disabled={pending}
                  onClick={() => {
                    startTransition(async () => {
                      await deletePrThreadComment({
                        data: {
                          orgId: props.orgId,
                          repoId: props.repoId,
                          pullNumber: props.pullNumber,
                          commentId: props.comment.id,
                        },
                      });
                      await props.onChanged();
                    });
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </button>
              ) : null}
            </div>
          ) : null}
        </header>

        {editing ? (
          <MentionComposer
            members={props.members}
            currentUserId={props.currentUserId}
            placeholder="Edit your comment. Use @ to mention a teammate."
            submitLabel="Save"
            initialValue={props.comment.body}
            onCancel={() => setEditing(false)}
            onSubmit={async (body) => {
              await updatePrThreadComment({
                data: {
                  orgId: props.orgId,
                  orgSlug: props.orgSlug,
                  repoId: props.repoId,
                  pullNumber: props.pullNumber,
                  commentId: props.comment.id,
                  body,
                },
              });
              setEditing(false);
              await props.onChanged();
            }}
          />
        ) : (
          <CommentMarkdown body={props.comment.body} members={props.members} deleted={deleted} />
        )}

        {!deleted && props.canComment && props.comment.canReply ? (
          <div className="pr-comment-footer">
            <button
              type="button"
              className="pr-comment-action"
              onClick={() => {
                setReplying((value) => !value);
                setEditing(false);
              }}
            >
              <Reply size={14} aria-hidden="true" />
              Reply
            </button>
          </div>
        ) : null}

        {replying ? (
          <MentionComposer
            members={props.members}
            currentUserId={props.currentUserId}
            placeholder="Write a reply. Use @ to mention a teammate."
            submitLabel="Reply"
            onCancel={() => setReplying(false)}
            onSubmit={async (body) => {
              await createPrThreadComment({
                data: {
                  orgId: props.orgId,
                  orgSlug: props.orgSlug,
                  repoId: props.repoId,
                  pullNumber: props.pullNumber,
                  body,
                  parentId: props.comment.id,
                },
              });
              setReplying(false);
              await props.onChanged();
            }}
          />
        ) : null}
      </div>
    </article>
  );
}

/**
 * Nested reply connector.
 * Last: one bordered elbow (border-left + border-bottom + radius) sized to the
 * avatar center — a single path with no mid-join and no stub below.
 * Non-last: one continuous vertical rail, plus a sibling branch whose height
 * equals the radius so its left edge is only the quarter-curve (no second
 * straight segment stacked on the rail).
 */
function CommentTreeConnector(props: { isLast: boolean }) {
  return (
    <span className={cn("pr-comment-connector", props.isLast && "is-last")} aria-hidden="true">
      {props.isLast ? null : <span className="pr-comment-connector-rail" />}
      <span className="pr-comment-connector-elbow" />
    </span>
  );
}

function CommentTreeNode(props: {
  node: PrThreadView;
  isLast: boolean;
  members: MentionableMember[];
  currentUserId: string;
  canComment: boolean;
  orgId: string;
  orgSlug: string;
  repoId: string;
  pullNumber: number;
  onChanged: () => Promise<void>;
}) {
  const nested = props.node.depth > 0;
  return (
    <div
      className={cn(
        "pr-comment-node",
        nested && "is-nested",
        props.isLast && "is-last",
        props.node.replies.length > 0 && "has-children",
      )}
    >
      {nested ? <CommentTreeConnector isLast={props.isLast} /> : null}
      <CommentCard
        comment={props.node.comment}
        members={props.members}
        currentUserId={props.currentUserId}
        canComment={props.canComment}
        orgId={props.orgId}
        orgSlug={props.orgSlug}
        repoId={props.repoId}
        pullNumber={props.pullNumber}
        onChanged={props.onChanged}
      />
      {props.node.replies.length > 0 ? (
        <div className="pr-comment-children">
          {props.node.replies.map((reply, index) => (
            <CommentTreeNode
              key={reply.comment.id}
              node={reply}
              isLast={index === props.node.replies.length - 1}
              members={props.members}
              currentUserId={props.currentUserId}
              canComment={props.canComment}
              orgId={props.orgId}
              orgSlug={props.orgSlug}
              repoId={props.repoId}
              pullNumber={props.pullNumber}
              onChanged={props.onChanged}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function useCommentHashHighlight() {
  useEffect(() => {
    const highlight = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash.startsWith("comment-")) return;
      const node = document.getElementById(hash);
      if (!node) return;
      node.scrollIntoView({ behavior: "smooth", block: "center" });
      node.classList.add("is-highlighted");
      window.setTimeout(() => node.classList.remove("is-highlighted"), 2400);
    };
    highlight();
    window.addEventListener("hashchange", highlight);
    return () => window.removeEventListener("hashchange", highlight);
  }, []);
}

export function PrMemberCommentsPanel(props: {
  orgId: string;
  orgSlug: string;
  repoId: string;
  pullNumber: number;
  threads: PrThreadView[];
  members: MentionableMember[];
  currentUserId: string;
  canComment: boolean;
  error?: string | null;
  onRefresh: () => Promise<void>;
}) {
  useCommentHashHighlight();
  return (
    <Panel className="settings-panel gitzmo-panel pr-comments-panel">
      <div className="panel-heading">
        <div>
          <h2>Discussion</h2>
          <p className="muted tiny">
            Workspace member comments and reply threads on this pull request.
          </p>
        </div>
      </div>

      {props.error ? (
        <p className="status-warn" role="alert">
          {props.error}
        </p>
      ) : null}

      {props.threads.length === 0 ? (
        <div className="pr-comments-empty">
          <EmptyState
            illustration="discussion"
            title="No discussion yet"
            description="Start a thread for your teammates."
            size="md"
          />
        </div>
      ) : (
        <div className="pr-comment-threads">
          {props.threads.map((thread, index) => (
            <CommentTreeNode
              key={thread.comment.id}
              node={thread}
              isLast={index === props.threads.length - 1}
              members={props.members}
              currentUserId={props.currentUserId}
              canComment={props.canComment}
              orgId={props.orgId}
              orgSlug={props.orgSlug}
              repoId={props.repoId}
              pullNumber={props.pullNumber}
              onChanged={props.onRefresh}
            />
          ))}
        </div>
      )}

      {props.canComment ? (
        <MentionComposer
          members={props.members}
          currentUserId={props.currentUserId}
          placeholder="Leave a comment. Type @ to mention a workspace member."
          submitLabel="Comment"
          onSubmit={async (body) => {
            await createPrThreadComment({
              data: {
                orgId: props.orgId,
                orgSlug: props.orgSlug,
                repoId: props.repoId,
                pullNumber: props.pullNumber,
                body,
              },
            });
            await props.onRefresh();
          }}
        />
      ) : (
        <p className="muted tiny">You can read discussion, but commenting is not available.</p>
      )}
    </Panel>
  );
}
