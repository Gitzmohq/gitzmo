import type { HTMLAttributes, ReactNode } from "react";

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

export type PageHeaderProps = HTMLAttributes<HTMLElement> & {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  /** Render breadcrumbs; apps pass Link-aware renderer. */
  renderBreadcrumbLink?: (item: BreadcrumbItem, className: string) => ReactNode;
};

export function PageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  renderBreadcrumbLink,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <header className={["gz-page-header", className].filter(Boolean).join(" ")} {...props}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav className="gz-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            {breadcrumbs.map((item, index) => {
              const isLast = index === breadcrumbs.length - 1;
              const key = `${item.href ?? "crumb"}:${item.label}:${index}`;
              return (
                <li key={key}>
                  {isLast ? (
                    <span className="gz-breadcrumb-current" aria-current="page">
                      {item.label}
                    </span>
                  ) : renderBreadcrumbLink ? (
                    renderBreadcrumbLink(item, "gz-breadcrumb-link")
                  ) : item.href ? (
                    <a href={item.href} className="gz-breadcrumb-link">
                      {item.label}
                    </a>
                  ) : (
                    <span className="gz-breadcrumb-text">{item.label}</span>
                  )}
                  {!isLast ? (
                    <span className="gz-breadcrumb-sep" aria-hidden="true">
                      /
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
      <div className="gz-page-header-row">
        <div className="gz-page-header-copy">
          <h1>{title}</h1>
          {description ? <p className="muted">{description}</p> : null}
        </div>
        {actions ? <div className="gz-page-header-actions">{actions}</div> : null}
      </div>
    </header>
  );
}
