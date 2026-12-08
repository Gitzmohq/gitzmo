import { Store } from "@tanstack/react-store";

export type ThemeMode = "light" | "dark" | "system";
export type ReposViewMode = "list" | "grid";

export type UiState = {
  commandMenuOpen: boolean;
  sidebarCollapsed: boolean;
  density: "comfortable" | "compact";
  theme: ThemeMode;
  reposView: ReposViewMode;
};

const THEME_KEY = "gitzmo.theme";
const REPOS_VIEW_KEY = "gitzmo.reposView";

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

function readReposView(): ReposViewMode {
  if (typeof window === "undefined") return "list";
  try {
    const raw = window.localStorage.getItem(REPOS_VIEW_KEY);
    if (raw === "list" || raw === "grid") return raw;
  } catch {
    /* ignore */
  }
  return "list";
}

export const uiStore = new Store<UiState>({
  commandMenuOpen: false,
  sidebarCollapsed: false,
  density: "comfortable",
  theme: "system",
  reposView: "list",
});

export function hydrateUiStore() {
  uiStore.setState((state) => ({
    ...state,
    theme: readTheme(),
    reposView: readReposView(),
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

export function setReposView(reposView: ReposViewMode) {
  uiStore.setState((state) => ({ ...state, reposView }));
  try {
    window.localStorage.setItem(REPOS_VIEW_KEY, reposView);
  } catch {
    /* ignore */
  }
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
