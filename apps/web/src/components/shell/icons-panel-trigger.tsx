import { SidebarTrigger, useSidebar } from "@gitzmo/ui";
import { Menu, PanelLeft } from "lucide-react";

export function DesktopSidebarTrigger() {
  return (
    <SidebarTrigger className="gz-desktop-only">
      <PanelLeft size={20} aria-hidden="true" />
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
      <Menu size={20} aria-hidden="true" />
    </button>
  );
}
