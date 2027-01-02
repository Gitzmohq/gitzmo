import {
  canApplyInstanceUpdate,
  canViewInstanceUpdates,
  resolveIsInstanceAdmin,
} from "@gitzmo/auth";
import {
  checkForUpdates,
  getInstanceVersion,
  getUpdaterConfig,
  isUpdateCheckEnabled,
  manualUpdateInstructions,
  type UpdaterStatus,
} from "@gitzmo/core";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getAuth, isAuthConfigured } from "./auth.server";

function instanceAdminFromSession(session: {
  user: { email?: string | null; isInstanceAdmin?: boolean | null };
}) {
  return resolveIsInstanceAdmin({
    email: session.user.email,
    isInstanceAdmin: session.user.isInstanceAdmin,
  });
}

async function requireSessionMembership(orgId: string) {
  if (!isAuthConfigured()) throw new Error("Auth is not configured");
  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  if (!session) throw new Error("Unauthorized");
  await getAuth().api.setActiveOrganization({
    headers,
    body: { organizationId: orgId },
  });
  const org = await getAuth().api.getFullOrganization({ headers });
  if (!org || org.id !== orgId) throw new Error("Organization not found");
  const membership = org.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  if (!membership) throw new Error("Forbidden");
  return { session, org, membership, headers };
}

function unavailableUpdater(message: string): UpdaterStatus {
  return {
    configured: false,
    state: "unavailable",
    phase: null,
    message,
    startedAt: null,
    finishedAt: null,
    log: [],
  };
}

async function fetchUpdaterStatus(): Promise<UpdaterStatus> {
  const config = getUpdaterConfig();
  if (!config.configured || !config.url) {
    return unavailableUpdater("Updater sidecar is not configured");
  }
  const token = process.env.GITZMO_UPDATER_TOKEN;
  if (!token) {
    return unavailableUpdater("Updater token is not configured");
  }

  try {
    const response = await fetch(`${config.url.replace(/\/$/, "")}/status`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });
    if (!response.ok) {
      return {
        configured: true,
        state: "unavailable",
        phase: null,
        message: `Updater status failed (${response.status})`,
        startedAt: null,
        finishedAt: null,
        log: [],
      };
    }
    const body = (await response.json()) as {
      state?: UpdaterStatus["state"];
      phase?: string | null;
      message?: string | null;
      startedAt?: string | null;
      finishedAt?: string | null;
      log?: string[];
    };
    return {
      configured: true,
      state: body.state ?? "idle",
      phase: body.phase ?? null,
      message: body.message ?? null,
      startedAt: body.startedAt ?? null,
      finishedAt: body.finishedAt ?? null,
      log: Array.isArray(body.log) ? body.log : [],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Updater unreachable";
    return {
      configured: true,
      state: "unavailable",
      phase: null,
      message,
      startedAt: null,
      finishedAt: null,
      log: [],
    };
  }
}

/** Lightweight shell indicator: instance admins only; empty for everyone else. */
export const getUpdateIndicator = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    if (!canViewInstanceUpdates({ isInstanceAdmin: instanceAdminFromSession(session) })) {
      return {
        visible: false as const,
        updateAvailable: false,
        behindBy: 0,
        version: getInstanceVersion().version,
      };
    }

    const checked = await checkForUpdates();
    return {
      visible: true as const,
      updateAvailable: checked.result.updateAvailable,
      behindBy: checked.result.behindBy,
      version: checked.version.version,
      gitShaShort: checked.version.gitShaShort,
      checksEnabled: checked.checksEnabled,
    };
  });

export const getUpdatesSettings = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    const isInstanceAdmin = instanceAdminFromSession(session);
    if (!canViewInstanceUpdates({ isInstanceAdmin })) throw new Error("Forbidden");

    const checked = await checkForUpdates();
    const updater = await fetchUpdaterStatus();
    const updaterConfig = getUpdaterConfig();
    return {
      canApply: canApplyInstanceUpdate({ isInstanceAdmin }),
      version: checked.version,
      checksEnabled: checked.checksEnabled,
      checkIntervalMs: checked.checkIntervalMs,
      result: checked.result,
      updater,
      updaterConfigured: updaterConfig.configured,
      manual: manualUpdateInstructions(),
    };
  });

export const checkUpdatesNow = createServerFn({ method: "POST" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    if (!canViewInstanceUpdates({ isInstanceAdmin: instanceAdminFromSession(session) })) {
      throw new Error("Forbidden");
    }
    if (!isUpdateCheckEnabled()) {
      throw new Error("Update checks are disabled on this instance");
    }

    const checked = await checkForUpdates({ force: true });
    return {
      version: checked.version,
      checksEnabled: checked.checksEnabled,
      checkIntervalMs: checked.checkIntervalMs,
      result: checked.result,
    };
  });

export const getUpdaterProgress = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    if (!canViewInstanceUpdates({ isInstanceAdmin: instanceAdminFromSession(session) })) {
      throw new Error("Forbidden");
    }
    return fetchUpdaterStatus();
  });

export const triggerInstanceUpdate = createServerFn({ method: "POST" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    if (!canApplyInstanceUpdate({ isInstanceAdmin: instanceAdminFromSession(session) })) {
      throw new Error("Forbidden");
    }

    const config = getUpdaterConfig();
    if (!config.configured || !config.url) {
      throw new Error("Updater sidecar is not configured");
    }
    const token = process.env.GITZMO_UPDATER_TOKEN;
    if (!token) throw new Error("Updater token is not configured");

    const response = await fetch(`${config.url.replace(/\/$/, "")}/update`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
      state?: string;
    };
    if (!response.ok) {
      throw new Error(body.error || body.message || `Updater returned ${response.status}`);
    }

    return {
      ok: true as const,
      message: body.message || "Update started",
      updater: await fetchUpdaterStatus(),
    };
  });
