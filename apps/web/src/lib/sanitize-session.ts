/**
 * Strip secrets from Better Auth session payloads before they cross to the client.
 * Route loaders / bootstrap must never serialize session.session.token.
 */

type SessionBag = {
  token?: unknown;
  [key: string]: unknown;
};

type SessionPayload = {
  user: unknown;
  session?: SessionBag | null;
  [key: string]: unknown;
};

export function sanitizeSessionForClient<T extends SessionPayload | null | undefined>(
  payload: T,
): T {
  if (!payload || typeof payload !== "object") return payload;
  const inner = payload.session;
  if (!inner || typeof inner !== "object") return payload;

  if (!("token" in inner)) return payload;

  const { token: _token, ...safeSession } = inner;
  return {
    ...payload,
    session: safeSession,
  };
}

/** True when a serialized payload still contains a session token (tests / asserts). */
export function sessionPayloadHasToken(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const session = (value as { session?: unknown }).session;
  if (!session || typeof session !== "object") return false;
  const token = (session as { token?: unknown }).token;
  return typeof token === "string" ? token.length > 0 : token != null;
}
