import { cn } from "#/lib/utils";
import { type IllustrationName, IllustrationScene } from "./scenes";

export type IllustrationSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASS: Record<IllustrationSize, string> = {
  xs: "gz-illust-svg is-xs",
  sm: "gz-illust-svg is-sm",
  md: "gz-illust-svg is-md",
  lg: "gz-illust-svg is-lg",
};

export function Illustration(props: {
  name: IllustrationName;
  size?: IllustrationSize;
  className?: string;
  animate?: boolean;
}) {
  const size = props.size ?? "md";
  return (
    <svg
      viewBox="0 0 160 128"
      className={cn(SIZE_CLASS[size], props.animate && "is-animated", props.className)}
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <IllustrationScene name={props.name} />
    </svg>
  );
}

export type { IllustrationName };
