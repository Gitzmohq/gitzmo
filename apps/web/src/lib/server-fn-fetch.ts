/**
 * TanStack Start's serverFnFetcher returns any `application/json` body without
 * checking HTTP status. Cloudflare Tunnel 502s often arrive as JSON because the
 * client sends `Accept: application/json`, so server functions can resolve to
 * garbage/`undefined` instead of throwing.
 *
 * Wrap fetch so non-2xx responses throw unless they look like TanStack payloads.
 */

const TSS_SERIALIZED = "x-tss-serialized";
const TSS_RAW = "x-tss-raw";

export function isTanStackServerFnErrorBody(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const value = body as Record<string, unknown>;
  if (value.isSerializedRedirect === true) return true;
  if (value.isNotFound === true) return true;
  return false;
}

export function serverFnFailureMessage(status: number, body: unknown): string {
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message;
    }
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error;
    }
  }
  return `Server function failed (${status})`;
}

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/**
 * Fetch wrapper for server-function RPC. Rejects non-2xx JSON that is not a
 * TanStack redirect/not-found body. Passes through TSS-serialized/raw responses
 * so Start can deserialize thrown values.
 */
export async function fetchServerFnStrict(
  input: RequestInfo | URL,
  init?: RequestInit,
  fetchImpl: FetchLike = globalThis.fetch.bind(globalThis),
): Promise<Response> {
  const response = await fetchImpl(input, init);
  if (response.ok) return response;

  if (response.headers.get(TSS_SERIALIZED) || response.headers.get(TSS_RAW)) {
    return response;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    // Start throws on non-OK non-JSON itself; leave that path alone.
    return response;
  }

  let body: unknown;
  try {
    body = await response.clone().json();
  } catch {
    throw new Error(serverFnFailureMessage(response.status, null));
  }

  if (isTanStackServerFnErrorBody(body)) {
    return response;
  }

  throw new Error(serverFnFailureMessage(response.status, body));
}
