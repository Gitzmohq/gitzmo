import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

const SHOW_DELAY_MS = 120;

/**
 * Slim top-of-viewport progress bar while a route transition / loader is pending.
 * Delayed slightly so instant navigations do not flash; respects reduced motion.
 */
export function NavigationProgress() {
  const isLoading = useRouterState({ select: (state) => state.isLoading });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [isLoading]);

  if (!visible) return null;

  return (
    <div
      className="gz-nav-progress"
      role="progressbar"
      aria-hidden="true"
      aria-valuetext="Navigating"
    >
      <div className="gz-nav-progress-bar" />
    </div>
  );
}
