import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "#/lib/utils";

const badgeVariants = cva("gz-badge", {
  variants: {
    variant: {
      default: "gz-badge-default",
      secondary: "gz-badge-secondary",
      success: "gz-badge-success",
      warning: "gz-badge-warning",
      danger: "gz-badge-danger",
      info: "gz-badge-info",
      outline: "gz-badge-outline",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
