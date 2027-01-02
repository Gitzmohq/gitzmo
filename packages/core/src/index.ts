import { type AuthAction, authorize, type Principal } from "@gitzmo/auth";

/** Shared domain helpers used by web, api, and worker. */
export function requirePermission(principal: Principal, action: AuthAction) {
  if (!authorize(principal, action, { orgId: principal.orgId })) {
    throw new Error(`Forbidden: ${action.resource}:${action.action}`);
  }
}

export const productName = "Gitzmo" as const;

export { createId } from "./ids";
export {
  formatUtcOffsetLabel,
  getServerTime,
  type ServerTimePayload,
} from "./server-time";
export {
  checkForUpdates,
  clearUpdateCheckCache,
  getUpdateCheckIntervalMs,
  getUpdaterConfig,
  isUpdateCheckEnabled,
  type LatestReleaseSummary,
  manualUpdateInstructions,
  type UpdateCheckOptions,
  type UpdateCheckResult,
  type UpdateCommitSummary,
  type UpdaterStatus,
} from "./updates";
export {
  getInstanceVersion,
  githubCommitUrl,
  githubCompareUrl,
  githubReleaseUrl,
  type InstanceVersion,
} from "./version";
