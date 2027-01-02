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
