import type { ReactNode } from "react";
import { cn } from "#/lib/utils";
import { Illustration, type IllustrationSize } from "./illustration";
import type { IllustrationName } from "./scenes";

export type EmptyStateProps = {
  illustration: IllustrationName;
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  size?: IllustrationSize;
  className?: string;
  /** Defaults to status for empty/info; pass alert for errors. */
  role?: "status" | "alert" | "presentation";
  animate?: boolean;
};

/**
 * Reusable empty / feedback block: decorative SVG + title/copy/action.
 * Meaning lives in the text; the SVG is aria-hidden.
 */
export function EmptyState(props: EmptyStateProps) {
  const size = props.size ?? (props.title ? "md" : "sm");
  const role = props.role ?? "status";

  return (
    <div className={cn("gz-empty-state", `is-${size}`, props.className)} role={role}>
      <Illustration
        name={props.illustration}
        size={size}
        animate={props.animate}
        className="gz-empty-state-art"
      />
      <div className="gz-empty-state-copy">
        {props.title ? <p className="gz-empty-state-title">{props.title}</p> : null}
        {props.description ? (
          <div className="gz-empty-state-description">{props.description}</div>
        ) : null}
        {props.action ? <div className="gz-empty-state-action">{props.action}</div> : null}
      </div>
    </div>
  );
}
