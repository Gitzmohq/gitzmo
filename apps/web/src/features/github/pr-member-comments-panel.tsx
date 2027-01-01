import { Panel } from "@gitzmo/ui";
import { MessageSquare, Pencil, Reply, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { RelativeTime } from "#/components/ui/relative-time";
import { MemberAvatar, MentionComposer } from "#/features/github/pr-mention-composer";
import { toDate } from "#/lib/format";
import {
  createPrThreadComment,
  deletePrThreadComment,
  type PrThreadCommentView,
  type PrThreadView,
  updatePrThreadComment,
} from "#/lib/pr-comments.functions";
import { type MentionableMember, segmentCommentBody } from "#/lib/pr-mentions";
import { cn } from "#/lib/utils";

function CommentBody(props: { body: string; members: MentionableMember[]; deleted?: boolean }) {
  if (props.deleted) {
    return <p className="muted pr-comment-deleted">This comment was deleted.</p>;
  }
  const segments = segmentCommentBody(props.body, props.members);
  return (
    <p className="pr-comment-body">
      {segments.map((segment) =>
        segment.type === "mention" ? (
          <span
            key={`mention-${segment.start}`}
            className={cn("pr-comment-mention", segment.userId && "is-resolved")}
            title={segment.userId ? undefined : "Unknown member"}
          >
            @{segment.handle}
          </span>
        ) : (
          <span key={`text-${segment.start}`}>{segment.value}</span>
        ),
      )}
    </p>
  );
}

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
  depth: "root" | "reply";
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
    <article
      className={cn("pr-comment", props.depth === "reply" && "is-reply")}
      id={`comment-${props.comment.id}`}
    >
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
          <CommentBody body={props.comment.body} members={props.members} deleted={deleted} />
        )}

        {!deleted && props.depth === "root" && props.canComment ? (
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
          <MessageSquare size={20} aria-hidden="true" />
          <p className="muted empty-state">No discussion yet. Start a thread for your teammates.</p>
        </div>
      ) : (
        <div className="pr-comment-threads">
          {props.threads.map((thread) => (
            <div key={thread.comment.id} className="pr-comment-thread">
              <CommentCard
                comment={thread.comment}
                members={props.members}
                currentUserId={props.currentUserId}
                canComment={props.canComment}
                depth="root"
                orgId={props.orgId}
                orgSlug={props.orgSlug}
                repoId={props.repoId}
                pullNumber={props.pullNumber}
                onChanged={props.onRefresh}
              />
              {thread.replies.length > 0 ? (
                <div className="pr-comment-replies">
                  {thread.replies.map((reply) => (
                    <CommentCard
                      key={reply.id}
                      comment={reply}
                      members={props.members}
                      currentUserId={props.currentUserId}
                      canComment={props.canComment}
                      depth="reply"
                      orgId={props.orgId}
                      orgSlug={props.orgSlug}
                      repoId={props.repoId}
                      pullNumber={props.pullNumber}
                      onChanged={props.onRefresh}
                    />
                  ))}
                </div>
              ) : null}
            </div>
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
