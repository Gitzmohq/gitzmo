import type { Database } from "@gitzmo/db";
import { invitation as invitationTable, user as userTable } from "@gitzmo/db/schema";
import { and, count, eq, gt, sql } from "drizzle-orm";

export const SIGNUP_CLOSED_MESSAGE =
  "New accounts are invite-only. Ask an organization owner for an invitation, or sign in if you already have an account.";

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** True when the instance has no users yet (first-run owner setup). */
export async function isFirstUserSetup(db: Database): Promise<boolean> {
  const [row] = await db.select({ value: count() }).from(userTable);
  return Number(row?.value ?? 0) === 0;
}

/** Pending org invitation for this email that has not expired. */
export async function hasPendingInvitation(db: Database, email: string): Promise<boolean> {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const [row] = await db
    .select({ value: count() })
    .from(invitationTable)
    .where(
      and(
        sql`lower(${invitationTable.email}) = ${normalized}`,
        eq(invitationTable.status, "pending"),
        gt(invitationTable.expiresAt, new Date()),
      ),
    );
  return Number(row?.value ?? 0) > 0;
}

/**
 * Open registration is limited to:
 * - first-run owner account (no users yet), or
 * - an email with a pending organization invitation.
 */
export async function canSignUpEmail(db: Database, email: string): Promise<boolean> {
  if (await isFirstUserSetup(db)) return true;
  return hasPendingInvitation(db, email);
}
