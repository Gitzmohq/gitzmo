import { createHash, randomBytes } from "node:crypto";
import { createId } from "@gitzmo/core";
import type { Database } from "@gitzmo/db";
import { apikey } from "@gitzmo/db/schema";
import { eq } from "drizzle-orm";

export const API_KEY_PREFIX = "gz_";

export type OrgApiKeyMetadata = {
  orgId: string;
  kind: "org";
};

export type OrgApiKeyRecord = {
  id: string;
  name: string | null;
  start: string | null;
  prefix: string | null;
  enabled: boolean | null;
  expiresAt: Date | null;
  createdAt: Date;
  metadata: OrgApiKeyMetadata | null;
};

export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex");
}

export function parseApiKeyMetadata(raw: string | null | undefined): OrgApiKeyMetadata | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { orgId?: unknown; kind?: unknown };
    if (typeof parsed.orgId !== "string" || !parsed.orgId) return null;
    if (parsed.kind !== "org") return null;
    return { orgId: parsed.orgId, kind: "org" };
  } catch {
    return null;
  }
}

export function extractBearerOrApiKey(headers: Headers): string | null {
  const xApiKey = headers.get("x-api-key")?.trim();
  if (xApiKey) return xApiKey;
  const auth = headers.get("authorization")?.trim();
  if (!auth) return null;
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  return match?.[1]?.trim() || null;
}

export function generateOrgApiKey(): { rawKey: string; start: string; hash: string } {
  const secret = randomBytes(24).toString("base64url");
  const rawKey = `${API_KEY_PREFIX}${secret}`;
  return {
    rawKey,
    start: rawKey.slice(0, 8),
    hash: hashApiKey(rawKey),
  };
}

export async function createOrgApiKey(options: {
  db: Database;
  orgId: string;
  userId: string;
  name: string;
  expiresAt?: Date | null;
}): Promise<{ record: OrgApiKeyRecord; rawKey: string }> {
  const generated = generateOrgApiKey();
  const id = createId("apk");
  const metadata: OrgApiKeyMetadata = { orgId: options.orgId, kind: "org" };
  const now = new Date();
  await options.db.insert(apikey).values({
    id,
    name: options.name,
    start: generated.start,
    prefix: API_KEY_PREFIX,
    key: generated.hash,
    userId: options.userId,
    enabled: true,
    rateLimitEnabled: false,
    expiresAt: options.expiresAt ?? null,
    createdAt: now,
    updatedAt: now,
    metadata: JSON.stringify(metadata),
  });
  return {
    rawKey: generated.rawKey,
    record: {
      id,
      name: options.name,
      start: generated.start,
      prefix: API_KEY_PREFIX,
      enabled: true,
      expiresAt: options.expiresAt ?? null,
      createdAt: now,
      metadata,
    },
  };
}

export async function listOrgApiKeys(options: {
  db: Database;
  orgId: string;
}): Promise<OrgApiKeyRecord[]> {
  const rows = await options.db.select().from(apikey);
  const out: OrgApiKeyRecord[] = [];
  for (const row of rows) {
    const metadata = parseApiKeyMetadata(row.metadata);
    if (!metadata || metadata.orgId !== options.orgId) continue;
    out.push({
      id: row.id,
      name: row.name,
      start: row.start,
      prefix: row.prefix,
      enabled: row.enabled,
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
      metadata,
    });
  }
  return out.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function revokeOrgApiKey(options: {
  db: Database;
  orgId: string;
  keyId: string;
}): Promise<boolean> {
  const rows = await options.db.select().from(apikey).where(eq(apikey.id, options.keyId)).limit(1);
  const row = rows[0];
  if (!row) return false;
  const metadata = parseApiKeyMetadata(row.metadata);
  if (!metadata || metadata.orgId !== options.orgId) return false;
  await options.db
    .update(apikey)
    .set({ enabled: false, updatedAt: new Date() })
    .where(eq(apikey.id, options.keyId));
  return true;
}

export type AuthenticatedApiKey = {
  keyId: string;
  userId: string;
  orgId: string;
  name: string | null;
};

export async function authenticateApiKey(options: {
  db: Database;
  rawKey: string;
  expectedOrgId?: string;
}): Promise<
  | { ok: true; auth: AuthenticatedApiKey }
  | { ok: false; status: 401 | 403; error: string }
> {
  const hash = hashApiKey(options.rawKey);
  const rows = await options.db.select().from(apikey).where(eq(apikey.key, hash)).limit(1);
  const row = rows[0];
  if (!row) {
    return { ok: false, status: 401, error: "Invalid API key" };
  }
  if (row.enabled === false) {
    return { ok: false, status: 401, error: "API key disabled" };
  }
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
    return { ok: false, status: 401, error: "API key expired" };
  }
  const metadata = parseApiKeyMetadata(row.metadata);
  if (!metadata?.orgId) {
    return { ok: false, status: 403, error: "API key is not bound to an organization" };
  }
  if (options.expectedOrgId && metadata.orgId !== options.expectedOrgId) {
    return { ok: false, status: 403, error: "API key does not belong to this organization" };
  }

  await options.db
    .update(apikey)
    .set({ lastRequest: new Date(), updatedAt: new Date() })
    .where(eq(apikey.id, row.id));

  return {
    ok: true,
    auth: {
      keyId: row.id,
      userId: row.userId,
      orgId: metadata.orgId,
      name: row.name,
    },
  };
}
