import type { HTMLAttributes, ReactNode } from "react";

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  children: ReactNode;
};

/** Local badge primitive — UI SDK has no Badge. */
export function Badge({ children, className, ...props }: BadgeProps) {
  return (
    <span className={["gitzmo-badge", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </span>
  );
}
