/**
 * Optional private-beta allowlist.
 * When both lists are empty/unset, access stays fully open (self-host default).
 */

export const BETA_PRIVATE_MESSAGE = "Gitzmo is in private beta";

export const BETA_PRIVATE_ERROR = "private_beta" as const;

export type BetaAllowlist = {
  githubLogins: ReadonlySet<string>;
  emails: ReadonlySet<string>;
};

export type BetaIdentity = {
  email?: string | null;
  emailVerified?: boolean | null;
  /** GitHub login / username when known (OAuth profile or stored field). */
  githubLogin?: string | null;
};

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

/** Split a comma/whitespace-separated env list into a normalized set. */
export function parseAllowlistList(raw: string | null | undefined): Set<string> {
  if (!raw) return new Set();
  const values = new Set<string>();
  for (const part of raw.split(/[,\s]+/)) {
    const normalized = normalizeToken(part);
    if (normalized) values.add(normalized);
  }
  return values;
}

export function parseBetaAllowlist(options: {
  githubLogins?: string | null;
  emails?: string | null;
}): BetaAllowlist {
  return {
    githubLogins: parseAllowlistList(options.githubLogins),
    emails: parseAllowlistList(options.emails),
  };
}

export function isAllowlistActive(allowlist: BetaAllowlist): boolean {
  return allowlist.githubLogins.size > 0 || allowlist.emails.size > 0;
}

/**
 * Returns true when access should be granted.
 * Email matches require `emailVerified === true`. GitHub logins match case-insensitively.
 */
export function isIdentityAllowed(identity: BetaIdentity, allowlist: BetaAllowlist): boolean {
  if (!isAllowlistActive(allowlist)) return true;

  const login = identity.githubLogin ? normalizeToken(identity.githubLogin) : "";
  if (login && allowlist.githubLogins.has(login)) {
    return true;
  }

  if (identity.emailVerified === true && identity.email) {
    const email = normalizeToken(identity.email);
    if (email && allowlist.emails.has(email)) {
      return true;
    }
  }

  return false;
}

export function assertIdentityAllowed(identity: BetaIdentity, allowlist: BetaAllowlist): void {
  if (isIdentityAllowed(identity, allowlist)) return;
  throw new Error(BETA_PRIVATE_MESSAGE);
}

export function betaRejectionResult() {
  return {
    error: BETA_PRIVATE_ERROR,
    errorDescription: BETA_PRIVATE_MESSAGE,
  };
}

export function isBetaNoticeEnabled(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const value = raw.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes" || value === "on";
}
