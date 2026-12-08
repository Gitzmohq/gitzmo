import { useEffect } from "react";
import { applyTheme, hydrateUiStore, uiStore } from "#/stores/ui";

/** Hydrate theme/sidebar prefs after mount. */
export function ThemeInit() {
  useEffect(() => {
    hydrateUiStore();
    applyTheme(uiStore.state.theme);

    const subscription = uiStore.subscribe(() => {
      applyTheme(uiStore.state.theme);
    });

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => {
      if (uiStore.state.theme === "system") applyTheme("system");
    };
    media.addEventListener("change", onScheme);

    return () => {
      subscription.unsubscribe();
      media.removeEventListener("change", onScheme);
    };
  }, []);

  return null;
}
