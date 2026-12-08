import { Store } from "@tanstack/react-store";

export type UiState = {
  commandMenuOpen: boolean;
  sidebarCollapsed: boolean;
  density: "comfortable" | "compact";
};

export const uiStore = new Store<UiState>({
  commandMenuOpen: false,
  sidebarCollapsed: false,
  density: "comfortable",
});
