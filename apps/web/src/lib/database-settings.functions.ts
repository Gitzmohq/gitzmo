import { canManageDatabaseSettings, resolveIsInstanceAdmin } from "@gitzmo/auth";
import {
  GENERIC_DATABASE_CONNECTION_ERROR,
  maskDatabaseUrl,
  resolveDatabaseUrl,
  validateDatabaseUrlFormat,
} from "@gitzmo/config";
import { createId, getUpdaterConfig, type UpdaterStatus } from "@gitzmo/core";
import { auditLog, testDatabaseConnection } from "@gitzmo/db";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getAuth, isAuthConfigured } from "./auth.server";
import { manualDatabaseUrlCommand } from "./database-settings-shared";
import { getDb } from "./db.server";

const connectionTestBuckets = new Map<string, { count: number; resetAt: number }>();
const CONNECTION_TEST_WINDOW_MS = 60_000;
const CONNECTION_TEST_MAX = 10;

function allowConnectionTest(userId: string): boolean {
  const now = Date.now();
  const bucket = connectionTestBuckets.get(userId);
  if (!bucket || bucket.resetAt <= now) {
    connectionTestBuckets.set(userId, { count: 1, resetAt: now + CONNECTION_TEST_WINDOW_MS });
    return true;
  }
  if (bucket.count >= CONNECTION_TEST_MAX) return false;
  bucket.count += 1;
  return true;
}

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

function currentDatabaseUrl(): string | undefined {
  return resolveDatabaseUrl(process.env);
}

async function writeAudit(options: {
  orgId: string;
  actorId: string;
  action: string;
  result: "success" | "failure";
  targetId?: string;
  headers: Headers;
}) {
  try {
    const db = getDb();
    await db.insert(auditLog).values({
      id: createId("aud"),
      orgId: options.orgId,
      actorId: options.actorId,
      principalType: "user",
      action: options.action,
      targetType: "instance_database",
      targetId: options.targetId ?? null,
      result: options.result,
      ip: options.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      userAgent: options.headers.get("user-agent") || null,
    });
  } catch {
    // Audit must not block the primary action; never include secrets in logs.
  }
}

export const getDatabaseSettings = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    if (!canManageDatabaseSettings({ isInstanceAdmin: instanceAdminFromSession(session) })) {
      throw new Error("Forbidden");
    }

    const url = currentDatabaseUrl();
    const masked = url ? maskDatabaseUrl(url) : null;
    const updater = await fetchUpdaterStatus();
    const updaterConfig = getUpdaterConfig();

    return {
      canManage: true as const,
      current: masked
        ? {
            masked: masked.masked,
            host: masked.host,
            database: masked.database,
            port: masked.port,
          }
        : null,
      bundledPasswordConfigured: Boolean(process.env.POSTGRES_PASSWORD?.trim()),
      updater,
      updaterConfigured: updaterConfig.configured,
      manualCommand: manualDatabaseUrlCommand(),
    };
  });

export const testDatabaseSettingsUrl = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; databaseUrl: string }) => input)
  .handler(async ({ data }) => {
    const { session, headers } = await requireSessionMembership(data.orgId);
    if (!canManageDatabaseSettings({ isInstanceAdmin: instanceAdminFromSession(session) })) {
      throw new Error("Forbidden");
    }
    if (!allowConnectionTest(session.user.id)) {
      return { ok: false as const, error: "Too many connection tests. Try again shortly." };
    }

    const format = validateDatabaseUrlFormat(data.databaseUrl);
    if (!format.ok) {
      await writeAudit({
        orgId: data.orgId,
        actorId: session.user.id,
        action: "instance.database.test",
        result: "failure",
        headers,
      });
      return { ok: false as const, error: format.error };
    }

    const tested = await testDatabaseConnection(data.databaseUrl);

    await writeAudit({
      orgId: data.orgId,
      actorId: session.user.id,
      action: "instance.database.test",
      result: tested.ok ? "success" : "failure",
      targetId: maskDatabaseUrl(data.databaseUrl).host ?? undefined,
      headers,
    });

    if (!tested.ok) {
      return { ok: false as const, error: GENERIC_DATABASE_CONNECTION_ERROR };
    }
    return {
      ok: true as const,
      masked: maskDatabaseUrl(data.databaseUrl).masked,
    };
  });

export const applyDatabaseSettingsUrl = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; databaseUrl: string }) => input)
  .handler(async ({ data }) => {
    const { session, headers } = await requireSessionMembership(data.orgId);
    if (!canManageDatabaseSettings({ isInstanceAdmin: instanceAdminFromSession(session) })) {
      throw new Error("Forbidden");
    }

    if (!allowConnectionTest(session.user.id)) {
      throw new Error("Too many connection tests. Try again shortly.");
    }

    const format = validateDatabaseUrlFormat(data.databaseUrl);
    if (!format.ok) throw new Error(format.error);

    const tested = await testDatabaseConnection(data.databaseUrl);
    if (!tested.ok) {
      await writeAudit({
        orgId: data.orgId,
        actorId: session.user.id,
        action: "instance.database.update",
        result: "failure",
        headers,
      });
      throw new Error(GENERIC_DATABASE_CONNECTION_ERROR);
    }

    const masked = maskDatabaseUrl(data.databaseUrl);
    const config = getUpdaterConfig();
    if (!config.configured || !config.url) {
      await writeAudit({
        orgId: data.orgId,
        actorId: session.user.id,
        action: "instance.database.update",
        result: "failure",
        targetId: masked.host ?? undefined,
        headers,
      });
      return {
        ok: false as const,
        updaterRequired: true as const,
        masked: masked.masked,
        manualCommand: manualDatabaseUrlCommand(masked.masked),
        message:
          "Updater sidecar is not configured. Use the CLI command below to write DATABASE_URL and recreate services.",
      };
    }

    const token = process.env.GITZMO_UPDATER_TOKEN;
    if (!token) throw new Error("Updater token is not configured");

    const response = await fetch(`${config.url.replace(/\/$/, "")}/database-url`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      // Send the URL only to the updater over the Compose network; never return it.
      body: JSON.stringify({ databaseUrl: data.databaseUrl.trim() }),
    });
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
      masked?: string;
    };
    if (!response.ok) {
      await writeAudit({
        orgId: data.orgId,
        actorId: session.user.id,
        action: "instance.database.update",
        result: "failure",
        targetId: masked.host ?? undefined,
        headers,
      });
      throw new Error(body.error || body.message || `Updater returned ${response.status}`);
    }

    await writeAudit({
      orgId: data.orgId,
      actorId: session.user.id,
      action: "instance.database.update",
      result: "success",
      targetId: masked.host ?? undefined,
      headers,
    });

    return {
      ok: true as const,
      updaterRequired: false as const,
      masked: body.masked || masked.masked,
      message: body.message || "Database URL update started",
      updater: await fetchUpdaterStatus(),
    };
  });

export const getDatabaseUpdaterProgress = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    if (!canManageDatabaseSettings({ isInstanceAdmin: instanceAdminFromSession(session) })) {
      throw new Error("Forbidden");
    }
    return fetchUpdaterStatus();
  });
