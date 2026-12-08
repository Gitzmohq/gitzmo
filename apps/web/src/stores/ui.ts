import { Store } from "@tanstack/react-store";

export type ThemeMode = "light" | "dark" | "system";

export type UiState = {
  commandMenuOpen: boolean;
  sidebarCollapsed: boolean;
  density: "comfortable" | "compact";
  theme: ThemeMode;
};

const THEME_KEY = "gitzmo.theme";

function readTheme(): ThemeMode {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    /* ignore */
  }
  return "system";
}

export const uiStore = new Store<UiState>({
  commandMenuOpen: false,
  sidebarCollapsed: false,
  density: "comfortable",
  theme: "system",
});

export function hydrateUiStore() {
  uiStore.setState((state) => ({
    ...state,
    theme: readTheme(),
  }));
}

export function setTheme(theme: ThemeMode) {
  uiStore.setState((state) => ({ ...state, theme }));
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
  applyTheme(theme);
}

export function resolveTheme(theme: ThemeMode): "light" | "dark" {
  if (theme === "light" || theme === "dark") return theme;
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: ThemeMode = uiStore.state.theme) {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(theme);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}
