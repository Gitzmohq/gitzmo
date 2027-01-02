import { normalizeEmail } from "./signup-gate";

/** Parse INSTANCE_ADMIN_EMAILS (comma or whitespace separated). */
export function parseInstanceAdminEmails(raw?: string | null): Set<string> {
  return new Set(
    String(raw || "")
      .split(/[,\s]+/)
      .map((part) => normalizeEmail(part))
      .filter(Boolean),
  );
}

export type InstanceAdminIdentity = {
  email?: string | null;
  isInstanceAdmin?: boolean | null;
};

/**
 * Instance admins can manage database settings and one-click updates.
 * Granted by the user.is_instance_admin flag (first user / migration) or INSTANCE_ADMIN_EMAILS.
 */
export function resolveIsInstanceAdmin(
  user: InstanceAdminIdentity,
  env: { INSTANCE_ADMIN_EMAILS?: string | null } = process.env,
): boolean {
  if (user.isInstanceAdmin === true) return true;
  const email = normalizeEmail(user.email || "");
  if (!email) return false;
  return parseInstanceAdminEmails(env.INSTANCE_ADMIN_EMAILS).has(email);
}
