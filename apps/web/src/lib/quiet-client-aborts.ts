/**
 * TanStack Start currently logs client disconnects (navigating away / HMR
 * cancelling an in-flight SSR or server-fn) as unhandled `Error: aborted`
 * with `code: 'ECONNRESET'` (see TanStack/router#8521). That is harmless —
 * the client is already gone — but it pollutes `vite dev` output.
 *
 * Upstream PR #8536 settles these quietly; until that lands in a release we
 * consume, filter only this exact abort signature from console.error.
 */

type Abortish = {
  message?: string;
  code?: string;
  name?: string;
  cause?: { code?: string; message?: string; name?: string };
};

export function isClientAbortError(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const err = value as Abortish;
  if (err.name === "AbortError") return true;
  if (err.cause?.name === "AbortError") return true;
  const message = err.message ?? "";
  const causeMessage = err.cause?.message ?? "";
  const code = err.code ?? err.cause?.code;
  if (message === "aborted" && (code === "ECONNRESET" || causeMessage === "aborted")) {
    return true;
  }
  return false;
}

export function installQuietClientAbortLogging(): () => void {
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    if (args.some(isClientAbortError)) return;
    originalError.apply(console, args as Parameters<typeof console.error>);
  };
  return () => {
    console.error = originalError;
  };
}
