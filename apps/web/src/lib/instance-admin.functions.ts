import { resolveIsInstanceAdmin } from "@gitzmo/auth";
import { user as userTable } from "@gitzmo/db/schema";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { eq } from "drizzle-orm";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

/**
 * Resolve instance-admin on the server (DB flag + INSTANCE_ADMIN_EMAILS).
 * Optionally persists the flag when the email is listed so client session fields stay in sync.
 */
export const getInstanceAdminStatus = createServerFn({ method: "GET" }).handler(async () => {
  if (!isAuthConfigured()) {
    return { isInstanceAdmin: false as const, authenticated: false as const };
  }
  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  if (!session) {
    return { isInstanceAdmin: false as const, authenticated: false as const };
  }

  const email = session.user.email;
  let flag = (session.user as { isInstanceAdmin?: boolean | null }).isInstanceAdmin === true;

  // Prefer the live DB column when present.
  try {
    const db = getDb();
    const [row] = await db
      .select({ isInstanceAdmin: userTable.isInstanceAdmin })
      .from(userTable)
      .where(eq(userTable.id, session.user.id))
      .limit(1);
    if (row) flag = row.isInstanceAdmin;
  } catch {
    // Fall back to session + env.
  }

  const isInstanceAdmin = resolveIsInstanceAdmin({
    email,
    isInstanceAdmin: flag,
  });

  // Sync DB flag for emails listed in INSTANCE_ADMIN_EMAILS.
  if (isInstanceAdmin && !flag) {
    try {
      const db = getDb();
      await db
        .update(userTable)
        .set({ isInstanceAdmin: true, updatedAt: new Date() })
        .where(eq(userTable.id, session.user.id));
    } catch {
      // Non-fatal; env allowlist still grants access this request.
    }
  }

  return { isInstanceAdmin, authenticated: true as const };
});
