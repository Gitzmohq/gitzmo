export async function withRateLimitRetry<T>(
  fn: () => Promise<T>,
  options?: { maxRetries?: number; onRetry?: (waitMs: number, attempt: number) => void },
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 4;
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      const waitMs = extractRetryAfterMs(error);
      if (waitMs == null || attempt > maxRetries) throw error;
      options?.onRetry?.(waitMs, attempt);
      await sleep(waitMs);
    }
  }
}

function extractRetryAfterMs(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const status = "status" in error ? Number(error.status) : undefined;
  const response =
    "response" in error ? (error.response as { headers?: Record<string, string> }) : undefined;
  const headers =
    response?.headers ??
    ("headers" in error ? (error.headers as Record<string, string>) : undefined);
  if (status !== 403 && status !== 429) return null;

  const retryAfter = headers?.["retry-after"] ?? headers?.["Retry-After"];
  if (retryAfter && /^\d+$/.test(retryAfter)) {
    return Number(retryAfter) * 1000;
  }
  const reset = headers?.["x-ratelimit-reset"] ?? headers?.["X-RateLimit-Reset"];
  if (reset && /^\d+$/.test(reset)) {
    const ms = Number(reset) * 1000 - Date.now();
    return Math.max(ms, 1_000);
  }
  return 2_000 * attemptFallback(attemptFromError(error));
}

function attemptFromError(_error: unknown) {
  return 1;
}

function attemptFallback(n: number) {
  return Math.min(2 ** n, 16);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
