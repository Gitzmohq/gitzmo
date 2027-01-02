/**
 * Pure helpers for the authenticated app shell bootstrap gate.
 * Kept free of router/server imports so SSR isolation tests can exercise them.
 */

export type AppBootstrapSession = {
  user: { id: string; name: string; email: string };
  session?: { id?: string; userId?: string } | null;
};

export type AppBootstrapData = {
  session: AppBootstrapSession | null;
  organizations: Array<{ id: string; name: string; slug: string; logo?: string | null }>;
  betaNotice: boolean;
  instanceVersion: string;
};

export type AppBootstrapGate =
  | {
      ok: true;
      session: AppBootstrapSession;
      organizations: AppBootstrapData["organizations"];
      betaNotice: boolean;
      instanceVersion: string;
    }
  | { ok: false; reason: "unauthenticated" | "no-organizations" };

/**
 * Decide whether bootstrap data may enter the authenticated shell.
 * Unauthenticated results never expose user fields.
 */
export function gateAppBootstrap(bootstrap: AppBootstrapData): AppBootstrapGate {
  if (!bootstrap.session) {
    return { ok: false, reason: "unauthenticated" };
  }
  if (bootstrap.organizations.length === 0) {
    return { ok: false, reason: "no-organizations" };
  }
  return {
    ok: true,
    session: bootstrap.session,
    organizations: bootstrap.organizations,
    betaNotice: bootstrap.betaNotice,
    instanceVersion: bootstrap.instanceVersion,
  };
}

export type ParallelOrgListOutcome<T> = { ok: true; orgs: T[] } | { ok: false; error: unknown };

/**
 * After a parallel session + listOrganizations fetch: empty orgs are fine when
 * there is no session, but a signed-in user must not treat a list failure as
 * "no organizations" (that incorrectly sends them to onboarding).
 */
export function organizationsFromParallelBootstrap<T>(
  session: unknown,
  outcome: ParallelOrgListOutcome<T>,
): T[] {
  if (!session) return [];
  if (!outcome.ok) {
    throw outcome.error instanceof Error
      ? outcome.error
      : new Error("Failed to list organizations");
  }
  return outcome.orgs;
}
