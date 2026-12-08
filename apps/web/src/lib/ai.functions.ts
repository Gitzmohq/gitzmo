import {
  aiProviderIds,
  isAiProviderId,
  PROVIDER_LABELS,
  SUGGESTED_MODELS,
  strictnessLevels,
} from "@gitzmo/ai";
import {
  canConfigureReview,
  canViewReview,
  principalFromMembership,
  requireOrgPermission,
} from "@gitzmo/auth";
import { createId } from "@gitzmo/core";
import { forOrg, withOrgRls } from "@gitzmo/db";
import {
  aiReviewRun,
  orgAiSettings,
  pullRequest,
  repo,
  repoReviewSettings,
} from "@gitzmo/db/schema";
import {
  parseIgnorePathsJson,
  parseStrictness,
  serializeIgnorePaths,
  settingsFromRow,
} from "@gitzmo/github/review-settings";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, desc, eq } from "drizzle-orm";
import { assertCanEnableReviews } from "./ai-gating";
import { getAuth, getAuthContext, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

/** Keep Node crypto off the client graph — only load inside server handlers. */
async function cryptoApi() {
  return import("@gitzmo/crypto");
}

async function aiTestApi() {
  return import("@gitzmo/ai");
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

async function requireKek() {
  const { loadKekFromEnv } = await cryptoApi();
  const { env } = getAuthContext();
  const kek = loadKekFromEnv({
    GITZMO_KEK: env.GITZMO_KEK,
    GITZMO_KEK_ID: env.GITZMO_KEK_ID,
  });
  if (!kek) {
    throw new Error("GITZMO_KEK is required to store AI API keys");
  }
  return kek;
}

function orgAiSettingsView(
  row: {
    provider: string;
    model: string;
    baseUrl: string | null;
    verifiedAt: Date | null;
    lastVerificationError: string | null;
    updatedAt: Date;
  } | null,
) {
  if (!row) {
    return {
      configured: false as const,
      provider: null,
      model: null,
      baseUrl: null,
      hasApiKey: false,
      verified: false,
      verifiedAt: null as Date | null,
      lastVerificationError: null as string | null,
      updatedAt: null as Date | null,
    };
  }
  return {
    configured: true as const,
    provider: row.provider,
    model: row.model,
    baseUrl: row.baseUrl,
    hasApiKey: true,
    verified: Boolean(row.verifiedAt),
    verifiedAt: row.verifiedAt,
    lastVerificationError: row.lastVerificationError,
    updatedAt: row.updatedAt,
  };
}

/** Public catalog for the AI settings form (no secrets). */
export const getAiProviderCatalog = createServerFn({ method: "GET" }).handler(async () => {
  return {
    providers: aiProviderIds.map((id) => ({
      id,
      label: PROVIDER_LABELS[id],
      models: SUGGESTED_MODELS[id],
    })),
    strictnessLevels: [...strictnessLevels],
  };
});

/**
 * Returns org AI settings metadata only — never the API key or ciphertext.
 */
export const getOrgAiSettings = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    // Any org member may see provider/model metadata; the API key is never selected.
    await requireSessionMembership(data.orgId);
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const rows = await tx
        .select({
          id: orgAiSettings.id,
          provider: orgAiSettings.provider,
          model: orgAiSettings.model,
          baseUrl: orgAiSettings.baseUrl,
          verifiedAt: orgAiSettings.verifiedAt,
          lastVerificationError: orgAiSettings.lastVerificationError,
          updatedAt: orgAiSettings.updatedAt,
        })
        .from(orgAiSettings)
        .where(forOrg(orgAiSettings, data.orgId))
        .limit(1);
      return orgAiSettingsView(rows[0] ?? null);
    });
  });

export const saveOrgAiSettings = createServerFn({ method: "POST" })
  .validator(
    (input: {
      orgId: string;
      provider: string;
      model: string;
      baseUrl?: string | null;
      apiKey?: string | null;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "aiKey", action: "manage" },
      data.orgId,
    );
    if (!isAiProviderId(data.provider)) {
      throw new Error("Unsupported AI provider");
    }
    if (!data.model.trim()) throw new Error("Model is required");

    const kek = await requireKek();
    const { encryptString, serializeEncryptedBlob } = await cryptoApi();
    const db = getDb();
    const now = new Date();

    await withOrgRls(db, data.orgId, async (tx) => {
      const existing = await tx
        .select()
        .from(orgAiSettings)
        .where(forOrg(orgAiSettings, data.orgId))
        .limit(1);
      const current = existing[0];
      const apiKey = data.apiKey?.trim();

      if (!current && !apiKey) {
        throw new Error("API key is required when configuring AI for the first time");
      }

      const keyChanged = Boolean(apiKey);
      const encryptedApiKey = apiKey
        ? serializeEncryptedBlob(encryptString(apiKey, kek))
        : current!.encryptedApiKey;
      const keyKekId = apiKey ? kek.id : current!.keyKekId;
      const baseUrl = data.provider === "openai-compatible" ? data.baseUrl?.trim() || null : null;
      // Saving or changing the key resets verification until Test connection succeeds.
      const providerChanged = current ? current.provider !== data.provider : true;
      const modelChanged = current ? current.model !== data.model.trim() : true;
      const baseUrlChanged = current ? (current.baseUrl ?? null) !== baseUrl : true;
      const resetVerification = keyChanged || providerChanged || modelChanged || baseUrlChanged;

      if (current) {
        await tx
          .update(orgAiSettings)
          .set({
            provider: data.provider,
            model: data.model.trim(),
            baseUrl,
            encryptedApiKey,
            keyKekId,
            ...(resetVerification ? { verifiedAt: null, lastVerificationError: null } : {}),
            updatedAt: now,
          })
          .where(eq(orgAiSettings.id, current.id));
      } else {
        await tx.insert(orgAiSettings).values({
          id: createId("ais"),
          orgId: data.orgId,
          provider: data.provider,
          model: data.model.trim(),
          baseUrl,
          encryptedApiKey,
          keyKekId,
          verifiedAt: null,
          lastVerificationError: null,
          createdAt: now,
          updatedAt: now,
        });
      }
    });

    return { ok: true };
  });

export const clearOrgAiSettings = createServerFn({ method: "POST" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "aiKey", action: "manage" },
      data.orgId,
    );
    const db = getDb();
    await withOrgRls(db, data.orgId, async (tx) => {
      await tx.delete(orgAiSettings).where(forOrg(orgAiSettings, data.orgId));
    });
    return { ok: true };
  });

/**
 * Runs a minimal Vercel AI SDK call with the decrypted org key.
 * Stores verified_at / last_verification_error. Never returns the key.
 */
export const testOrgAiConnection = createServerFn({ method: "POST" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "aiKey", action: "manage" },
      data.orgId,
    );

    const kek = await requireKek();
    const { decryptString, parseEncryptedBlob } = await cryptoApi();
    const { testAiConnection } = await aiTestApi();
    const db = getDb();
    const now = new Date();

    const result = await withOrgRls(db, data.orgId, async (tx) => {
      const rows = await tx
        .select()
        .from(orgAiSettings)
        .where(forOrg(orgAiSettings, data.orgId))
        .limit(1);
      const row = rows[0];
      if (!row) {
        throw new Error("Save an AI key before testing the connection");
      }
      if (!isAiProviderId(row.provider)) {
        throw new Error("Unsupported AI provider");
      }

      let apiKey: string;
      try {
        apiKey = decryptString(parseEncryptedBlob(row.encryptedApiKey), kek);
      } catch {
        throw new Error("Failed to decrypt organization AI API key");
      }

      const test = await testAiConnection({
        provider: row.provider,
        model: row.model,
        apiKey,
        baseUrl: row.baseUrl,
      });

      if (test.ok) {
        await tx
          .update(orgAiSettings)
          .set({
            verifiedAt: now,
            lastVerificationError: null,
            updatedAt: now,
          })
          .where(eq(orgAiSettings.id, row.id));
        return {
          ok: true as const,
          verified: true,
          verifiedAt: now,
          lastVerificationError: null as string | null,
        };
      }

      await tx
        .update(orgAiSettings)
        .set({
          verifiedAt: null,
          lastVerificationError: test.error,
          updatedAt: now,
        })
        .where(eq(orgAiSettings.id, row.id));
      return {
        ok: false as const,
        verified: false,
        verifiedAt: null as Date | null,
        lastVerificationError: test.error,
      };
    });

    return result;
  });

export const getRepoReviewSettings = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewReview(membership.role) && !canConfigureReview(membership.role)) {
      throw new Error("Forbidden");
    }
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const repos = await tx
        .select()
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
        .limit(1);
      if (!repos[0]) throw new Error("Repo not found");
      const rows = await tx
        .select()
        .from(repoReviewSettings)
        .where(
          and(forOrg(repoReviewSettings, data.orgId), eq(repoReviewSettings.repoId, data.repoId)),
        )
        .limit(1);
      const aiRows = await tx
        .select({
          verifiedAt: orgAiSettings.verifiedAt,
        })
        .from(orgAiSettings)
        .where(forOrg(orgAiSettings, data.orgId))
        .limit(1);
      const settings = settingsFromRow(rows[0] ?? null);
      return {
        ...settings,
        aiKeyVerified: Boolean(aiRows[0]?.verifiedAt),
      };
    });
  });

export const saveRepoReviewSettings = createServerFn({ method: "POST" })
  .validator(
    (input: {
      orgId: string;
      repoId: string;
      enabled: boolean;
      ignorePaths: string[];
      strictness: string;
      reviewDrafts: boolean;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "review", action: "configure" },
      data.orgId,
    );
    const strictness = parseStrictness(data.strictness);
    const db = getDb();
    const now = new Date();
    await withOrgRls(db, data.orgId, async (tx) => {
      const repos = await tx
        .select()
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
        .limit(1);
      if (!repos[0]) throw new Error("Repo not found");

      if (data.enabled) {
        const aiRows = await tx
          .select({ verifiedAt: orgAiSettings.verifiedAt })
          .from(orgAiSettings)
          .where(forOrg(orgAiSettings, data.orgId))
          .limit(1);
        assertCanEnableReviews({
          enabled: true,
          aiKeyVerified: Boolean(aiRows[0]?.verifiedAt),
        });
      }

      const existing = await tx
        .select()
        .from(repoReviewSettings)
        .where(
          and(forOrg(repoReviewSettings, data.orgId), eq(repoReviewSettings.repoId, data.repoId)),
        )
        .limit(1);
      const ignorePaths = serializeIgnorePaths(data.ignorePaths);
      if (existing[0]) {
        await tx
          .update(repoReviewSettings)
          .set({
            enabled: data.enabled,
            ignorePaths,
            strictness,
            reviewDrafts: data.reviewDrafts,
            updatedAt: now,
          })
          .where(eq(repoReviewSettings.id, existing[0].id));
      } else {
        await tx.insert(repoReviewSettings).values({
          id: createId("rrs"),
          orgId: data.orgId,
          repoId: data.repoId,
          enabled: data.enabled,
          ignorePaths,
          strictness,
          reviewDrafts: data.reviewDrafts,
          createdAt: now,
          updatedAt: now,
        });
      }
    });
    return { ok: true };
  });

export const listAiReviewRunsForPull = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string; pullNumber: number }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewReview(membership.role)) throw new Error("Forbidden");
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const rows = await tx
        .select({
          id: aiReviewRun.id,
          pullNumber: aiReviewRun.pullNumber,
          headSha: aiReviewRun.headSha,
          status: aiReviewRun.status,
          outcome: aiReviewRun.outcome,
          summary: aiReviewRun.summary,
          findingCount: aiReviewRun.findingCount,
          trigger: aiReviewRun.trigger,
          error: aiReviewRun.error,
          createdAt: aiReviewRun.createdAt,
          completedAt: aiReviewRun.completedAt,
        })
        .from(aiReviewRun)
        .where(
          and(
            forOrg(aiReviewRun, data.orgId),
            eq(aiReviewRun.repoId, data.repoId),
            eq(aiReviewRun.pullNumber, data.pullNumber),
          ),
        )
        .orderBy(desc(aiReviewRun.createdAt))
        .limit(50);
      return rows;
    });
  });

export const getPullRequestDetail = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string; pullNumber: number }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewReview(membership.role)) throw new Error("Forbidden");
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const repos = await tx
        .select()
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
        .limit(1);
      if (!repos[0]) throw new Error("Repo not found");
      const prs = await tx
        .select()
        .from(pullRequest)
        .where(
          and(
            forOrg(pullRequest, data.orgId),
            eq(pullRequest.repoId, data.repoId),
            eq(pullRequest.number, data.pullNumber),
          ),
        )
        .limit(1);
      if (!prs[0]) throw new Error("Pull request not found");
      return { repo: repos[0], pullRequest: prs[0] };
    });
  });

/** Exported for tests — ignore path JSON helpers stay server-side. */
export { parseIgnorePathsJson };
