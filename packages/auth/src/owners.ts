import type { AppRole } from "./access";

export function parseRoles(role: string | null | undefined): AppRole[] {
  if (!role) return [];
  return role
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean) as AppRole[];
}

export function memberHasOwnerRole(role: string | null | undefined) {
  return parseRoles(role).includes("owner");
}

/**
 * Prevent demoting/removing the last remaining owner.
 * Better Auth stores multi-roles as comma-separated strings.
 */
export function assertNotLastOwner(options: {
  targetMemberRole: string;
  nextRole?: string | null;
  ownerCount: number;
  action: "remove" | "update-role";
}) {
  const currentlyOwner = memberHasOwnerRole(options.targetMemberRole);
  if (!currentlyOwner) return;

  const stillOwnerAfter =
    options.action === "remove"
      ? false
      : memberHasOwnerRole(options.nextRole ?? options.targetMemberRole);

  if (!stillOwnerAfter && options.ownerCount <= 1) {
    throw new Error("Cannot remove or demote the last owner of an organization");
  }
}

export function countOwners(members: Array<{ role: string }>) {
  return members.filter((member) => memberHasOwnerRole(member.role)).length;
}
