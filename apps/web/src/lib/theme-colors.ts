/** Read concrete CSS color tokens for canvas/WebGL code that cannot use var(). */

export type VizThemeColors = {
  mode: "light" | "dark";
  bg: string;
  panel: string;
  panelElevated: string;
  border: string;
  text: string;
  textSecondary: string;
  accent: string;
};

const FALLBACKS: VizThemeColors = {
  mode: "light",
  bg: "#f7f8fa",
  panel: "#f4f5f7",
  panelElevated: "#ffffff",
  border: "rgba(0, 0, 0, 0.08)",
  text: "#1a1a1a",
  textSecondary: "#666666",
  accent: "#0d9488",
};

/** Convert any CSS color (including oklch/oklab) to rgb()/rgba() for WebGL libs. */
function cssColorToRgb(color: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.fillStyle = "#000000";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    if (a === 0) return fallback;
    if (a === 255) return `rgb(${r}, ${g}, ${b})`;
    return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
  } catch {
    return fallback;
  }
}

/** Resolve a CSS custom property to a WebGL-safe rgb()/rgba() color. */
function resolveCssColor(varName: string, fallback: string, el?: Element | null): string {
  if (typeof window === "undefined" || typeof document === "undefined") return fallback;
  const host = el instanceof HTMLElement ? el : document.documentElement;
  const probe = document.createElement("span");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  probe.style.color = `var(${varName})`;
  host.appendChild(probe);
  const color = window.getComputedStyle(probe).color;
  host.removeChild(probe);
  if (!color || color === "transparent") return fallback;
  return cssColorToRgb(color, fallback);
}

export function resolvedColorMode(root: HTMLElement = document.documentElement): "light" | "dark" {
  if (root.dataset.theme === "light") return "light";
  if (root.dataset.theme === "dark") return "dark";
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function readVizThemeColors(el?: Element | null): VizThemeColors {
  if (typeof window === "undefined") return FALLBACKS;
  return {
    mode: resolvedColorMode(document.documentElement),
    bg: resolveCssColor("--ui-bg", FALLBACKS.bg, el),
    panel: resolveCssColor("--ui-panel", FALLBACKS.panel, el),
    panelElevated: resolveCssColor("--ui-panel-elevated", FALLBACKS.panelElevated, el),
    border: resolveCssColor("--ui-border", FALLBACKS.border, el),
    text: resolveCssColor("--ui-text", FALLBACKS.text, el),
    textSecondary: resolveCssColor("--ui-text-secondary", FALLBACKS.textSecondary, el),
    accent: resolveCssColor("--ui-accent", FALLBACKS.accent, el),
  };
}

/** Fire when `data-theme` or system preference changes so canvas scenes can refresh. */
export function subscribeThemeChange(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const root = document.documentElement;
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}
