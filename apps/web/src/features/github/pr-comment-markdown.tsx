import { useMemo } from "react";
import { renderCommentMarkdown } from "#/lib/pr-comment-markdown";
import type { MentionableMember } from "#/lib/pr-mentions";

export function CommentMarkdown(props: {
  body: string;
  members: MentionableMember[];
  deleted?: boolean;
}) {
  const html = useMemo(
    () => (props.deleted ? "" : renderCommentMarkdown(props.body, props.members)),
    [props.body, props.members, props.deleted],
  );

  if (props.deleted) {
    return <p className="muted pr-comment-deleted">This comment was deleted.</p>;
  }

  return (
    <div
      className="pr-comment-markdown"
      // Sanitized HTML from renderCommentMarkdown; mentions are injected after sanitization.
      // biome-ignore lint/security/noDangerouslySetInnerHtml: HTML is sanitized before render
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
