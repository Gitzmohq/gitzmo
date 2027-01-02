import { useCallback, useEffect, useRef, useState } from "react";
import { getCodeIndexStatus, triggerCodeReindex } from "#/lib/code.functions";

const POLL_MS = 2500;
const MAX_WAIT_MS = 15 * 60 * 1000;

export type ReindexPollState = {
  /** True while queuing or while the index job is still running. */
  pending: boolean;
  indexing: boolean;
  error: string | null;
  onReindex: () => void;
};

/**
 * Queue a code.index job and poll until it finishes (or fails).
 * Callers pass `refresh` to reload view data after each status check.
 */
export function useReindexPoll(options: {
  orgId: string;
  repoId: string | undefined;
  refresh: () => Promise<void>;
}): ReindexPollState {
  const [watching, setWatching] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sawActiveRef = useRef(false);
  const startedAtRef = useRef(0);

  const refresh = options.refresh;

  useEffect(() => {
    const repoId = options.repoId;
    if (!watching || !repoId) return;

    let cancelled = false;

    const stop = (nextError: string | null) => {
      setWatching(false);
      setIndexing(false);
      setError(nextError);
      sawActiveRef.current = false;
    };

    const tick = async () => {
      try {
        const status = await getCodeIndexStatus({
          data: { orgId: options.orgId, repoId },
        });
        if (cancelled) return;

        await refresh();
        if (cancelled) return;

        if (status.indexing) {
          sawActiveRef.current = true;
          setIndexing(true);
          return;
        }

        const failed =
          status.job?.status === "failed" ||
          status.snapshotStatus === "error" ||
          Boolean(status.snapshotError);
        if (failed) {
          stop(status.job?.lastError ?? status.snapshotError ?? "Indexing failed");
          return;
        }

        if (sawActiveRef.current) {
          stop(null);
          return;
        }

        if (Date.now() - startedAtRef.current > 20_000) {
          stop("Index job did not start. Check that the worker is running.");
        }
      } catch (err) {
        if (cancelled) return;
        stop(err instanceof Error ? err.message : "Indexing failed");
      }
    };

    void tick();
    const timer = window.setInterval(() => {
      if (Date.now() - startedAtRef.current > MAX_WAIT_MS) {
        stop("Indexing timed out. Try again.");
        return;
      }
      void tick();
    }, POLL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [watching, options.orgId, options.repoId, refresh]);

  const onReindex = useCallback(() => {
    const repoId = options.repoId;
    if (!repoId || watching) return;
    setError(null);
    setIndexing(true);
    sawActiveRef.current = false;
    startedAtRef.current = Date.now();
    setWatching(true);
    void (async () => {
      try {
        await triggerCodeReindex({
          data: { orgId: options.orgId, repoId },
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to queue re-index");
        setWatching(false);
        setIndexing(false);
      }
    })();
  }, [options.orgId, options.repoId, watching]);

  return {
    pending: watching,
    indexing,
    error,
    onReindex,
  };
}
