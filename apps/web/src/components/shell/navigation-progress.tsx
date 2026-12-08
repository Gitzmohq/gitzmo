import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  completeProgress,
  focusMainHeading,
  loadedAnnouncement,
  NAV_PROGRESS_FADE_MS,
  NAV_PROGRESS_MAX_TRICKLE,
  NAV_PROGRESS_SHOW_DELAY_MS,
  NAV_PROGRESS_TRICKLE_MS,
  prefersReducedMotion,
  startProgress,
  trickleProgress,
} from "#/lib/navigation-progress";

type Phase = "idle" | "loading" | "finishing";

/**
 * Slim NProgress-style bar for route transitions, plus a polite live region.
 * Instant navigations stay silent; slow ones announce and move focus to main.
 */
export function NavigationProgress() {
  const isLoading = useRouterState({ select: (state) => state.isLoading });
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const announcedLoadingRef = useRef(false);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    let showTimer: number | undefined;
    let trickleTimer: number | undefined;
    let finishTimer: number | undefined;
    let settleTimer: number | undefined;
    let clearAnnounceTimer: number | undefined;

    const clearTimers = () => {
      if (showTimer !== undefined) window.clearTimeout(showTimer);
      if (trickleTimer !== undefined) window.clearInterval(trickleTimer);
      if (finishTimer !== undefined) window.clearTimeout(finishTimer);
      if (settleTimer !== undefined) window.clearTimeout(settleTimer);
      if (clearAnnounceTimer !== undefined) window.clearTimeout(clearAnnounceTimer);
    };

    if (isLoading) {
      clearTimers();
      announcedLoadingRef.current = false;
      reducedMotionRef.current = prefersReducedMotion();

      showTimer = window.setTimeout(() => {
        setPhase("loading");
        setProgress(startProgress());
        setAnnouncement("Loading…");
        announcedLoadingRef.current = true;

        if (reducedMotionRef.current) {
          // Static mid-progress state; no trickle animation.
          setProgress(NAV_PROGRESS_MAX_TRICKLE);
          return;
        }

        trickleTimer = window.setInterval(() => {
          setProgress((current) => trickleProgress(current));
        }, NAV_PROGRESS_TRICKLE_MS);
      }, NAV_PROGRESS_SHOW_DELAY_MS);

      return clearTimers;
    }

    // Loading finished after a slow navigation that already surfaced UI.
    if (announcedLoadingRef.current) {
      clearTimers();
      setProgress(completeProgress());
      setPhase("finishing");
      finishTimer = window.setTimeout(() => {
        setPhase("idle");
        setProgress(0);
      }, NAV_PROGRESS_FADE_MS);
      // Wait a tick so the new route's heading/title are in the DOM.
      settleTimer = window.setTimeout(() => {
        setAnnouncement(loadedAnnouncement());
        focusMainHeading();
      }, 40);
      clearAnnounceTimer = window.setTimeout(() => {
        setAnnouncement("");
      }, 1600);
      announcedLoadingRef.current = false;
      return clearTimers;
    }

    // Instant navigation: never flashed the bar or announced.
    clearTimers();
    setPhase("idle");
    setProgress(0);
    return clearTimers;
  }, [isLoading]);

  const visible = phase !== "idle";

  return (
    <>
      {visible ? (
        <div
          className={phase === "finishing" ? "gz-nav-progress is-finishing" : "gz-nav-progress"}
          aria-hidden="true"
        >
          <div className="gz-nav-progress-bar" style={{ transform: `scaleX(${progress})` }} />
        </div>
      ) : null}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </>
  );
}
