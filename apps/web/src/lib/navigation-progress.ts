/** NProgress-inspired helpers for the top navigation bar. */

/** Hide the bar for cached / near-instant navigations. */
export const NAV_PROGRESS_SHOW_DELAY_MS = 160;
export const NAV_PROGRESS_TRICKLE_MS = 350;
export const NAV_PROGRESS_FADE_MS = 220;
export const NAV_PROGRESS_MINIMUM = 0.08;
export const NAV_PROGRESS_MAX_TRICKLE = 0.9;

export function clampProgress(n: number, min = 0, max = 1): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

/** Advance toward ~90% with a diminishing random step (NProgress.inc). */
export function trickleProgress(current: number, max = NAV_PROGRESS_MAX_TRICKLE): number {
  if (current >= max) return current;
  const remaining = 1 - current;
  const amount = remaining * clampProgress(Math.random() * current, 0.1, 0.95);
  return clampProgress(current + Math.max(0.01, amount), NAV_PROGRESS_MINIMUM, max);
}

export function startProgress(): number {
  return NAV_PROGRESS_MINIMUM;
}

export function completeProgress(): number {
  return 1;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Prefer the document title over a generic "Page loaded" when it is meaningful. */
export function loadedAnnouncement(
  title = typeof document !== "undefined" ? document.title : "",
): string {
  const cleaned = title.replace(/\s*[|·—-]\s*Gitzmo\s*$/i, "").trim();
  if (cleaned && cleaned.toLowerCase() !== "gitzmo") {
    return cleaned;
  }
  return "Page loaded";
}

/** Focus the primary heading inside main after a slow navigation. */
export function focusMainHeading(): void {
  if (typeof document === "undefined") return;
  const main = document.getElementById("main");
  if (!main) return;
  const heading = main.querySelector<HTMLElement>("h1, h2");
  if (!heading) return;
  if (!heading.hasAttribute("tabindex")) {
    heading.tabIndex = -1;
  }
  heading.focus({ preventScroll: true });
}
