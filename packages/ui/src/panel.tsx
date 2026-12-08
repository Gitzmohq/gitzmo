import type { HTMLAttributes, ReactNode } from "react";

export type PanelProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
};

/** Local panel primitive — UI SDK has no Card. */
export function Panel({ children, className, ...props }: PanelProps) {
  return (
    <section className={["gitzmo-panel", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </section>
  );
}
