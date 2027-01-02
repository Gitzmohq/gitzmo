import { Button } from "@ui-sdk/react/button";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { EmptyState } from "#/components/illustrations";
import { CommentMarkdown } from "#/features/github/pr-comment-markdown";
import {
  activeMentionQuery,
  filterMentionCandidates,
  type MentionableMember,
  mentionHandleForMember,
} from "#/lib/pr-mentions";
import { cn } from "#/lib/utils";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const second = parts[1] ?? "";
  if (!first) return "?";
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.slice(0, 1)}${second.slice(0, 1)}`.toUpperCase();
}

export function MemberAvatar(props: { name: string; image?: string | null; size?: "sm" | "md" }) {
  const sizeClass = props.size === "sm" ? "is-sm" : "";
  if (props.image) {
    return (
      <span className={cn("pr-comment-avatar", sizeClass)}>
        <img src={props.image} alt="" width={28} height={28} />
      </span>
    );
  }
  return (
    <span className={cn("pr-comment-avatar", sizeClass)} aria-hidden="true">
      {initials(props.name)}
    </span>
  );
}

export function MentionComposer(props: {
  members: MentionableMember[];
  currentUserId: string;
  placeholder: string;
  submitLabel: string;
  initialValue?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  forceOpenMentions?: boolean;
  initialMode?: "write" | "preview";
  onSubmit?: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const listId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(props.initialValue ?? "");
  const [caret, setCaret] = useState(() => (props.initialValue ?? "").length);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(0);
  const [mode, setMode] = useState<"write" | "preview">(props.initialMode ?? "write");

  useEffect(() => {
    if (!props.autoFocus || mode !== "write") return;
    textareaRef.current?.focus();
    const end = (props.initialValue ?? "").length;
    textareaRef.current?.setSelectionRange(end, end);
  }, [props.autoFocus, props.initialValue, mode]);

  const active = useMemo(() => {
    if (mode !== "write") return null;
    if (props.forceOpenMentions) {
      const queryMatch = value.match(/@([A-Za-z0-9._-]*)$/);
      if (queryMatch) {
        const query = queryMatch[1] ?? "";
        return { query, start: value.length - query.length - 1, end: value.length };
      }
    }
    return activeMentionQuery(value, caret);
  }, [value, caret, props.forceOpenMentions, mode]);

  const candidates = useMemo(() => {
    if (!active) return [];
    return filterMentionCandidates(props.members, active.query, [props.currentUserId]);
  }, [active, props.members, props.currentUserId]);

  const mentionKey = `${active?.query ?? ""}:${candidates.map((member) => member.userId).join(",")}`;
  // Reset keyboard highlight whenever the candidate set changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: mentionKey is the intentional reset signal
  useEffect(() => {
    setHighlight(0);
  }, [mentionKey]);

  const insertMention = (member: MentionableMember) => {
    if (!active) return;
    const handle = mentionHandleForMember(member);
    const before = value.slice(0, active.start);
    const after = value.slice(active.end);
    const next = `${before}@${handle} ${after}`;
    const nextCaret = before.length + handle.length + 2;
    setValue(next);
    setCaret(nextCaret);
    requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const submit = () => {
    const body = value.trim();
    if (!body || props.disabled || !props.onSubmit) return;
    setError(null);
    startTransition(async () => {
      try {
        await props.onSubmit?.(body);
        setValue("");
        setCaret(0);
        setMode("write");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save comment");
      }
    });
  };

  return (
    <div className="pr-comment-composer">
      <div className="pr-composer-toolbar">
        <div className="pr-composer-tabs" role="tablist" aria-label="Comment editor">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "write"}
            className={cn("pr-composer-tab", mode === "write" && "is-active")}
            onClick={() => setMode("write")}
          >
            Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "preview"}
            className={cn("pr-composer-tab", mode === "preview" && "is-active")}
            onClick={() => setMode("preview")}
          >
            Preview
          </button>
        </div>
        <p className="muted tiny pr-composer-hint">Markdown supported</p>
      </div>

      {mode === "write" ? (
        <label className="field">
          <span className="sr-only">{props.placeholder}</span>
          <textarea
            ref={textareaRef}
            value={value}
            placeholder={props.placeholder}
            disabled={pending || props.disabled}
            rows={3}
            onChange={(event) => {
              setValue(event.target.value);
              setCaret(event.target.selectionStart);
            }}
            onClick={(event) => setCaret(event.currentTarget.selectionStart)}
            onKeyUp={(event) => setCaret(event.currentTarget.selectionStart)}
            onKeyDown={(event) => {
              if (!active || candidates.length === 0) {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault();
                  submit();
                }
                return;
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setHighlight((current) => (current + 1) % candidates.length);
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setHighlight((current) => (current - 1 + candidates.length) % candidates.length);
              } else if (event.key === "Enter" || event.key === "Tab") {
                event.preventDefault();
                const selected = candidates[highlight];
                if (selected) insertMention(selected);
              } else if (event.key === "Escape") {
                event.preventDefault();
                setCaret(active.start);
              }
            }}
            aria-autocomplete="list"
            aria-controls={candidates.length > 0 ? listId : undefined}
          />
        </label>
      ) : (
        <div className="pr-composer-preview" role="tabpanel">
          {value.trim() ? (
            <CommentMarkdown body={value} members={props.members} />
          ) : (
            <EmptyState illustration="generic" size="xs" description="Nothing to preview." />
          )}
        </div>
      )}

      {mode === "write" && candidates.length > 0 ? (
        <div className="pr-mention-menu" id={listId} role="listbox" aria-label="Mention members">
          {candidates.map((member, index) => {
            const handle = mentionHandleForMember(member);
            return (
              <button
                key={member.userId}
                type="button"
                role="option"
                aria-selected={index === highlight}
                className={cn("pr-mention-option", index === highlight && "is-active")}
                onMouseDown={(event) => {
                  event.preventDefault();
                  insertMention(member);
                }}
              >
                <MemberAvatar name={member.name || member.email} image={member.image} size="sm" />
                <span className="pr-mention-option-meta">
                  <span className="pr-mention-option-name">{member.name || handle}</span>
                  <span className="muted tiny">@{handle}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {error ? (
        <p className="status-warn" role="alert">
          {error}
        </p>
      ) : null}

      <div className="button-row pr-comment-composer-actions">
        {props.onCancel ? (
          <Button
            type="button"
            className="sdk-button secondary"
            disabled={pending}
            onClick={props.onCancel}
          >
            Cancel
          </Button>
        ) : null}
        {props.onSubmit ? (
          <Button
            type="button"
            className="sdk-button"
            disabled={pending || props.disabled || !value.trim()}
            onClick={submit}
          >
            {pending ? "Saving…" : props.submitLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
