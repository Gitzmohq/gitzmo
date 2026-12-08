import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  createContext,
  type HTMLAttributes,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";

export type SidebarState = "expanded" | "collapsed";
export type SidebarVariant = "sidebar" | "floating" | "inset";
export type SidebarCollapsible = "offcanvas" | "icon" | "none";

type SidebarContextValue = {
  state: SidebarState;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggleCollapsed: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  toggleMobile: () => void;
  variant: SidebarVariant;
  collapsible: SidebarCollapsible;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error("useSidebar must be used within SidebarProvider");
  return ctx;
}

const STORAGE_KEY = "gitzmo.sidebar.collapsed";

function readStoredCollapsed(fallback: boolean) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return fallback;
    return raw === "1" || raw === "true";
  } catch {
    return fallback;
  }
}

export type SidebarProviderProps = {
  children: ReactNode;
  defaultCollapsed?: boolean;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  persist?: boolean;
  variant?: SidebarVariant;
  collapsible?: SidebarCollapsible;
  style?: CSSProperties;
  className?: string;
};

export function SidebarProvider({
  children,
  defaultCollapsed = false,
  collapsed: collapsedProp,
  onCollapsedChange,
  persist = true,
  variant = "inset",
  collapsible = "icon",
  style,
  className,
}: SidebarProviderProps) {
  const [collapsedInternal, setCollapsedInternal] = useState(defaultCollapsed);
  const [hydrated, setHydrated] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!persist) {
      setHydrated(true);
      return;
    }
    setCollapsedInternal(readStoredCollapsed(defaultCollapsed));
    setHydrated(true);
  }, [defaultCollapsed, persist]);

  const collapsed = collapsedProp ?? collapsedInternal;

  const setCollapsed = useCallback(
    (next: boolean) => {
      onCollapsedChange?.(next);
      if (collapsedProp === undefined) setCollapsedInternal(next);
      if (persist && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
        } catch {
          /* ignore quota / private mode */
        }
      }
    },
    [collapsedProp, onCollapsedChange, persist],
  );

  const toggleCollapsed = useCallback(() => setCollapsed(!collapsed), [collapsed, setCollapsed]);
  const toggleMobile = useCallback(() => setMobileOpen((open) => !open), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "b") return;
      if (!(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      const mobile = window.matchMedia("(max-width: 860px)").matches;
      if (mobile) toggleMobile();
      else toggleCollapsed();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleCollapsed, toggleMobile]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const value = useMemo<SidebarContextValue>(
    () => ({
      state: collapsed ? "collapsed" : "expanded",
      collapsed,
      setCollapsed,
      toggleCollapsed,
      mobileOpen,
      setMobileOpen,
      toggleMobile,
      variant,
      collapsible,
    }),
    [collapsed, setCollapsed, toggleCollapsed, mobileOpen, toggleMobile, variant, collapsible],
  );

  return (
    <SidebarContext.Provider value={value}>
      <div
        className={["gz-sidebar-provider", className].filter(Boolean).join(" ")}
        data-collapsed={collapsed ? "true" : "false"}
        data-hydrated={hydrated ? "true" : "false"}
        data-mobile-open={mobileOpen ? "true" : "false"}
        data-variant={variant}
        data-collapsible={collapsible}
        style={style}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export type SidebarProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
  variant?: SidebarVariant;
  collapsible?: SidebarCollapsible;
};

export function Sidebar({
  children,
  className,
  variant: variantProp,
  collapsible: collapsibleProp,
  ...props
}: SidebarProps) {
  const ctx = useSidebar();
  const state = ctx.state;
  const mobileOpen = ctx.mobileOpen;
  const setMobileOpen = ctx.setMobileOpen;
  const variant = variantProp ?? ctx.variant;
  const collapsible = collapsibleProp ?? ctx.collapsible;
  const titleId = useId();

  return (
    <>
      <div
        className={["gz-sidebar-backdrop", mobileOpen ? "is-open" : ""].filter(Boolean).join(" ")}
        hidden={!mobileOpen}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={["gz-sidebar", className].filter(Boolean).join(" ")}
        data-state={state}
        data-variant={variant}
        data-collapsible={collapsible}
        data-mobile-open={mobileOpen ? "true" : "false"}
        aria-labelledby={titleId}
        {...props}
      >
        <h2 id={titleId} className="sr-only">
          Primary navigation
        </h2>
        {children}
      </aside>
    </>
  );
}

export function SidebarHeader({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={["gz-sidebar-header", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
}

export function SidebarContent({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={["gz-sidebar-content", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
}

export function SidebarFooter({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={["gz-sidebar-footer", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
}

export function SidebarGroup({
  label,
  children,
  className,
  ...props
}: HTMLAttributes<HTMLElement> & { label?: string }) {
  return (
    <section className={["gz-sidebar-group", className].filter(Boolean).join(" ")} {...props}>
      {label ? <p className="gz-sidebar-group-label">{label}</p> : null}
      {children}
    </section>
  );
}

export type SidebarItemProps = {
  label: string;
  icon?: ReactNode;
  active?: boolean;
  href?: string;
  /** App-provided link renderer (TanStack Link, etc.). */
  renderLink?: (opts: {
    className: string;
    children: ReactNode;
    "aria-current"?: "page";
    "aria-label"?: string;
  }) => ReactNode;
  onClick?: () => void;
  className?: string;
};

export function SidebarItem({
  label,
  icon,
  active,
  renderLink,
  onClick,
  className,
}: SidebarItemProps) {
  const { collapsed, setMobileOpen } = useSidebar();
  const classes = ["gz-sidebar-item", active ? "is-active" : "", className]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      {icon ? <span className="gz-sidebar-item-icon">{icon}</span> : null}
      <span className="gz-sidebar-item-label">{label}</span>
    </>
  );

  const handleNavigate = () => {
    setMobileOpen(false);
    onClick?.();
  };

  if (renderLink) {
    return (
      <div className="gz-sidebar-item-wrap" data-tooltip={collapsed ? label : undefined}>
        {renderLink({
          className: classes,
          children: content,
          "aria-current": active ? "page" : undefined,
          "aria-label": collapsed ? label : undefined,
        })}
        {collapsed ? (
          <span className="gz-sidebar-tooltip" role="tooltip">
            {label}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="gz-sidebar-item-wrap" data-tooltip={collapsed ? label : undefined}>
      <button
        type="button"
        className={classes}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? label : undefined}
        onClick={handleNavigate}
      >
        {content}
      </button>
      {collapsed ? (
        <span className="gz-sidebar-tooltip" role="tooltip">
          {label}
        </span>
      ) : null}
    </div>
  );
}

export function SidebarTrigger({
  className,
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { collapsed, toggleCollapsed, toggleMobile } = useSidebar();

  return (
    <button
      type="button"
      className={["gz-icon-button", className].filter(Boolean).join(" ")}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-pressed={collapsed}
      title="Toggle sidebar (Ctrl/⌘B)"
      onClick={(event) => {
        onClick?.(event);
        if (typeof window !== "undefined" && window.matchMedia("(max-width: 860px)").matches) {
          toggleMobile();
        } else {
          toggleCollapsed();
        }
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export function SidebarInset({ children, className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <div className={["gz-sidebar-inset", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
}

export type SettingsNavItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  active?: boolean;
  renderLink: (opts: {
    className: string;
    children: ReactNode;
    "aria-current"?: "page";
    "aria-label"?: string;
  }) => ReactNode;
};

export type SettingsSidebarProps = HTMLAttributes<HTMLElement> & {
  title?: string;
  items: SettingsNavItem[];
};

export function SettingsSidebar({
  title = "Settings",
  items,
  className,
  ...props
}: SettingsSidebarProps) {
  return (
    <nav
      className={["gz-settings-sidebar", className].filter(Boolean).join(" ")}
      aria-label={title}
      {...props}
    >
      <p className="gz-settings-sidebar-title">{title}</p>
      <ul className="gz-settings-sidebar-list">
        {items.map((item) => (
          <li key={item.id}>
            {item.renderLink({
              className: ["gz-settings-nav-item", item.active ? "is-active" : ""]
                .filter(Boolean)
                .join(" "),
              "aria-current": item.active ? "page" : undefined,
              children: (
                <>
                  {item.icon ? <span className="gz-sidebar-item-icon">{item.icon}</span> : null}
                  <span>{item.label}</span>
                </>
              ),
            })}
          </li>
        ))}
      </ul>
    </nav>
  );
}
