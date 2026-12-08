import { IconMenu, IconPanelLeft, SidebarTrigger, useSidebar } from "@gitzmo/ui";

export function DesktopSidebarTrigger() {
  return (
    <SidebarTrigger className="gz-desktop-only">
      <IconPanelLeft />
    </SidebarTrigger>
  );
}

export function MobileSidebarTrigger() {
  const { toggleMobile, mobileOpen } = useSidebar();
  return (
    <button
      type="button"
      className="gz-icon-button gz-mobile-only"
      aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
      aria-expanded={mobileOpen}
      aria-controls="app-sidebar"
      onClick={() => toggleMobile()}
    >
      <IconMenu />
    </button>
  );
}
