import type { ReactNode } from "react";
import { cn } from "#/lib/utils";

const AVATAR_TONES = ["tone-a", "tone-b", "tone-c", "tone-d", "tone-e", "tone-f"] as const;

function avatarTone(seed: string): (typeof AVATAR_TONES)[number] {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length] ?? "tone-a";
}

function initials(label: string): string {
  const parts = label
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return label.slice(0, 2).toUpperCase() || "?";
}

/** Truncated text with a native tooltip for the full value. */
export function TruncatedText(props: { children: ReactNode; title?: string; className?: string }) {
  const title = props.title ?? (typeof props.children === "string" ? props.children : undefined);
  return (
    <span className={cn("gz-truncate", props.className)} title={title}>
      {props.children}
    </span>
  );
}

/** Person / author cell with a compact avatar and truncated login. */
export function PersonCell(props: { login: string | null | undefined; className?: string }) {
  const login = props.login?.trim() || null;
  if (!login) {
    return <span className={cn("gz-person-cell is-empty", props.className)}>-</span>;
  }
  return (
    <span className={cn("gz-person-cell", props.className)} title={login}>
      <span className={cn("gz-person-avatar", avatarTone(login))} aria-hidden="true">
        {initials(login)}
      </span>
      <span className="gz-person-login">{login}</span>
    </span>
  );
}
