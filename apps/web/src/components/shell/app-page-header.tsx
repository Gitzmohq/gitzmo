import { type BreadcrumbItem, PageHeader, type PageHeaderProps } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

type AppBreadcrumb = BreadcrumbItem & {
  to?: string;
  params?: Record<string, string>;
  search?: Record<string, unknown>;
};

export function AppPageHeader(
  props: Omit<PageHeaderProps, "breadcrumbs" | "renderBreadcrumbLink"> & {
    breadcrumbs?: AppBreadcrumb[];
    actions?: ReactNode;
  },
) {
  const { breadcrumbs, ...rest } = props;

  return (
    <PageHeader
      {...rest}
      breadcrumbs={breadcrumbs}
      renderBreadcrumbLink={(item, className) => {
        const crumb = item as AppBreadcrumb;
        if (!crumb.to) {
          return <span className="gz-breadcrumb-text">{crumb.label}</span>;
        }
        return (
          <Link
            // Route targets vary by page; keep this helper flexible.
            to={crumb.to as "/$org"}
            params={crumb.params as { org: string }}
            search={crumb.search as never}
            className={className}
          >
            {crumb.label}
          </Link>
        );
      }}
    />
  );
}
