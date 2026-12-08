import type { ReactNode, SVGProps } from "react";

export type IconProps = SVGProps<SVGSVGElement> & {
  title?: string;
};

function IconShell({ title, children, ...props }: IconProps & { children: ReactNode }) {
  const labelled = Boolean(title);
  return (
    // Decorative icons are wrapped by labelled buttons/links; titled icons expose <title>.
    // biome-ignore lint/a11y/noSvgWithoutTitle: title is optional for aria-hidden decorative icons
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={labelled ? undefined : true}
      role={labelled ? "img" : undefined}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export function IconHome(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </IconShell>
  );
}

export function IconRepo(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M4 4h12a2 2 0 0 1 2 2v14l-4-2-4 2-4-2-4 2V6a2 2 0 0 1 2-2Z" />
      <path d="M8 8h8" />
      <path d="M8 12h8" />
    </IconShell>
  );
}

export function IconPullRequest(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="6" cy="6" r="2.25" />
      <circle cx="6" cy="18" r="2.25" />
      <circle cx="18" cy="18" r="2.25" />
      <path d="M6 8.25v7.5" />
      <path d="M18 15.75V10a4 4 0 0 0-4-4H8.25" />
    </IconShell>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4" />
    </IconShell>
  );
}

export function IconPanelLeft(props: IconProps) {
  return (
    <IconShell {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </IconShell>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="m6 9 6 6 6-6" />
    </IconShell>
  );
}

export function IconSun(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </IconShell>
  );
}

export function IconMoon(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M21 14.5A8.5 8.5 0 0 1 9.5 3 7 7 0 1 0 21 14.5Z" />
    </IconShell>
  );
}

export function IconUser(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </IconShell>
  );
}

export function IconLogout(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M10 17H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h5" />
      <path d="M15 12H8" />
      <path d="m18 8 4 4-4 4" />
    </IconShell>
  );
}

export function IconMenu(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </IconShell>
  );
}

export function IconX(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </IconShell>
  );
}

export function IconUsers(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="9" cy="8" r="3" />
      <path d="M2.5 19a6.5 6.5 0 0 1 13 0" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16 19a5 5 0 0 1 5.5-4.8" />
    </IconShell>
  );
}

export function IconPlug(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M9 7V3M15 7V3" />
      <path d="M7 7h10v5a5 5 0 0 1-10 0V7Z" />
      <path d="M12 17v4" />
    </IconShell>
  );
}

export function IconSliders(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
      <path d="M2 14h4M10 8h4M18 16h4" />
    </IconShell>
  );
}
