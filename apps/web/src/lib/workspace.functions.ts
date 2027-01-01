import { canViewAnalytics, canViewRepos, canViewReview } from "@gitzmo/auth";
import { computeBugStats, listBugDetections } from "@gitzmo/bug-detection";
import { forOrg, withOrgRls } from "@gitzmo/db";
import {
  aiReviewRun,
  codeSnapshot,
  orgAiSettings,
  pullRequest,
  pullRequestMetric,
  pullRequestReview,
  repo,
  user,
} from "@gitzmo/db/schema";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { hasBugDetection } from "#/generated/features";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";
import {
  compareBugsBySeverityThenDate,
  durationMs,
  labelsMentionLogin,
  matchesOrgPullFilter,
  matchesSearch,
  median,
  modularityScoreFromCycles,
  type OrgPullFilter,
  type OrgPullListItem,
  titleMentionsLogin,
} from "./workspace-filters";

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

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

async function loadGithubLogin(userId: string): Promise<string | null> {
  const db = getDb();
  const rows = await db
    .select({ githubLogin: user.githubLogin })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0]?.githubLogin ?? null;
}

function clampPageSize(value: number | undefined): number {
  if (!value || value < 1) return DEFAULT_PAGE_SIZE;
  return Math.min(MAX_PAGE_SIZE, Math.floor(value));
}

function clampPage(value: number | undefined): number {
  if (!value || value < 1) return 1;
  return Math.floor(value);
}

export const listOrgPullRequests = createServerFn({ method: "GET" })
  .validator(
    (input: {
      orgId: string;
      filter?: OrgPullFilter;
      repoId?: string;
      state?: string;
      q?: string;
      page?: number;
      pageSize?: number;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { membership, session } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");

    const githubLogin = await loadGithubLogin(session.user.id);
    const filter = data.filter ?? "all";
    const page = clampPage(data.page);
    const pageSize = clampPageSize(data.pageSize);
    const db = getDb();

    return withOrgRls(db, data.orgId, async (tx) => {
      const enabledRepos = await tx
        .select({ id: repo.id, fullName: repo.fullName })
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.enabled, true)));
      const enabledIds = enabledRepos.map((row) => row.id);
      const repoNameById = new Map(enabledRepos.map((row) => [row.id, row.fullName]));

      if (enabledIds.length === 0) {
        return {
          items: [] as OrgPullListItem[],
          total: 0,
          page,
          pageSize,
          githubLogin,
          repoOptions: [] as Array<{ id: string; fullName: string }>,
        };
      }

      const conditions = [forOrg(pullRequest, data.orgId), inArray(pullRequest.repoId, enabledIds)];
      if (data.repoId) conditions.push(eq(pullRequest.repoId, data.repoId));
      if (data.state && data.state !== "all") conditions.push(eq(pullRequest.state, data.state));

      const rows = await tx
        .select({
          id: pullRequest.id,
          repoId: pullRequest.repoId,
          number: pullRequest.number,
          title: pullRequest.title,
          state: pullRequest.state,
          draft: pullRequest.draft,
          authorLogin: pullRequest.authorLogin,
          checksStatus: pullRequest.checksStatus,
          htmlUrl: pullRequest.htmlUrl,
          labelsJson: pullRequest.labelsJson,
          githubUpdatedAt: pullRequest.githubUpdatedAt,
          updatedAt: pullRequest.updatedAt,
        })
        .from(pullRequest)
        .where(and(...conditions))
        .orderBy(desc(pullRequest.githubUpdatedAt), desc(pullRequest.updatedAt))
        .limit(500);

      const prIds = rows.map((row) => row.id);
      const gitzmoReviewed = new Set<string>();
      const humanCounts = new Map<string, number>();

      if (prIds.length) {
        const [aiRuns, reviews, metrics] = await Promise.all([
          tx
            .select({
              pullRequestId: aiReviewRun.pullRequestId,
              status: aiReviewRun.status,
            })
            .from(aiReviewRun)
            .where(
              and(
                forOrg(aiReviewRun, data.orgId),
                inArray(aiReviewRun.pullRequestId, prIds),
                inArray(aiReviewRun.status, ["completed", "failed", "running", "queued"]),
              ),
            ),
          tx
            .select({
              pullRequestId: pullRequestReview.pullRequestId,
              authorLogin: pullRequestReview.authorLogin,
            })
            .from(pullRequestReview)
            .where(
              and(
                forOrg(pullRequestReview, data.orgId),
                inArray(pullRequestReview.pullRequestId, prIds),
              ),
            ),
          tx
            .select({
              pullRequestId: pullRequestMetric.pullRequestId,
              humanReviewCount: pullRequestMetric.humanReviewCount,
              gitzmoAiReviewCount: pullRequestMetric.gitzmoAiReviewCount,
            })
            .from(pullRequestMetric)
            .where(
              and(
                forOrg(pullRequestMetric, data.orgId),
                inArray(pullRequestMetric.pullRequestId, prIds),
              ),
            ),
        ]);

        for (const run of aiRuns) {
          if (run.status === "completed" || run.status === "failed") {
            gitzmoReviewed.add(run.pullRequestId);
          }
        }
        const metricIds = new Set<string>();
        for (const metric of metrics) {
          metricIds.add(metric.pullRequestId);
          humanCounts.set(metric.pullRequestId, metric.humanReviewCount);
          if (metric.gitzmoAiReviewCount > 0) gitzmoReviewed.add(metric.pullRequestId);
        }
        for (const review of reviews) {
          const login = review.authorLogin?.toLowerCase() ?? "";
          if (!login) continue;
          if (login.includes("gitzmo") || login.endsWith("[bot]")) {
            if (login.includes("gitzmo")) gitzmoReviewed.add(review.pullRequestId);
            continue;
          }
          if (metricIds.has(review.pullRequestId)) continue;
          humanCounts.set(review.pullRequestId, (humanCounts.get(review.pullRequestId) ?? 0) + 1);
        }
      }

      const mapped: OrgPullListItem[] = rows.map((row) => {
        const mentionsLogin =
          titleMentionsLogin(row.title, githubLogin) ||
          labelsMentionLogin(row.labelsJson, githubLogin);
        return {
          id: row.id,
          repoId: row.repoId,
          repoFullName: repoNameById.get(row.repoId) ?? row.repoId,
          number: row.number,
          title: row.title,
          state: row.state,
          draft: row.draft,
          authorLogin: row.authorLogin,
          checksStatus: row.checksStatus,
          htmlUrl: row.htmlUrl,
          githubUpdatedAt: row.githubUpdatedAt,
          updatedAt: row.updatedAt,
          hasGitzmoReview: gitzmoReviewed.has(row.id),
          humanReviewCount: humanCounts.get(row.id) ?? 0,
          mentionsLogin,
        };
      });

      const filtered = mapped.filter((item) => {
        if (!matchesOrgPullFilter(item, filter, githubLogin)) return false;
        if (
          !matchesSearch(
            `${item.repoFullName} #${item.number} ${item.title} ${item.authorLogin ?? ""}`,
            data.q,
          )
        ) {
          return false;
        }
        return true;
      });

      const total = filtered.length;
      const start = (page - 1) * pageSize;
      const items = filtered.slice(start, start + pageSize);

      return {
        items,
        total,
        page,
        pageSize,
        githubLogin,
        repoOptions: enabledRepos,
      };
    });
  });

export const listOrgBugs = createServerFn({ method: "GET" })
  .validator(
    (input: {
      orgId: string;
      repoId?: string;
      severity?: string;
      status?: string;
      page?: number;
      pageSize?: number;
    }) => input,
  )
  .handler(async ({ data }) => {
    if (!hasBugDetection) throw new Error("Bug detection feature is disabled");
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");

    const page = clampPage(data.page);
    const pageSize = clampPageSize(data.pageSize);
    const db = getDb();

    const enabledRepos = await withOrgRls(db, data.orgId, async (tx) =>
      tx
        .select({ id: repo.id, fullName: repo.fullName, lastBugScanAt: repo.lastBugScanAt })
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.enabled, true))),
    );
    const enabledIds = new Set(enabledRepos.map((row) => row.id));
    const repoNameById = new Map(enabledRepos.map((row) => [row.id, row.fullName]));

    const [allBugs, filteredBugs] = await Promise.all([
      listBugDetections(db, {
        orgId: data.orgId,
        repoId: data.repoId,
        limit: 5_000,
      }),
      listBugDetections(db, {
        orgId: data.orgId,
        repoId: data.repoId,
        severity: data.severity,
        status: data.status,
        limit: 500,
      }),
    ]);

    const allScoped = allBugs.filter((bug) => enabledIds.has(bug.repoId));
    const scoped = filteredBugs
      .filter((bug) => enabledIds.has(bug.repoId))
      .map((bug) => ({
        id: bug.id,
        slug: bug.slug,
        title: bug.title,
        summary: bug.summary,
        category: bug.category,
        language: bug.language,
        severity: bug.severity,
        confidence: bug.confidence,
        filePath: bug.filePath,
        status: bug.status,
        verifier: bug.verifier,
        repoId: bug.repoId,
        repoFullName: repoNameById.get(bug.repoId) ?? bug.repoId,
        createdAt: bug.createdAt.toISOString(),
        updatedAt: bug.updatedAt.toISOString(),
      }))
      .sort(compareBugsBySeverityThenDate);

    const stats = computeBugStats(allScoped);
    const total = scoped.length;
    const start = (page - 1) * pageSize;
    const items = scoped.slice(start, start + pageSize);
    const lastScanAt = enabledRepos
      .map((row) => row.lastBugScanAt)
      .filter((value): value is Date => Boolean(value))
      .sort((a, b) => b.getTime() - a.getTime())[0];

    return {
      items,
      total,
      page,
      pageSize,
      stats,
      lastScanAt: lastScanAt?.toISOString() ?? null,
      repoOptions: enabledRepos.map((row) => ({ id: row.id, fullName: row.fullName })),
    };
  });

export const listOrgReviewRuns = createServerFn({ method: "GET" })
  .validator(
    (input: {
      orgId: string;
      repoId?: string;
      status?: string;
      page?: number;
      pageSize?: number;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewReview(membership.role)) throw new Error("Forbidden");

    const page = clampPage(data.page);
    const pageSize = clampPageSize(data.pageSize);
    const db = getDb();

    return withOrgRls(db, data.orgId, async (tx) => {
      const [aiSettingsRows, enabledRepos] = await Promise.all([
        tx
          .select({
            id: orgAiSettings.id,
            verifiedAt: orgAiSettings.verifiedAt,
            lastVerificationError: orgAiSettings.lastVerificationError,
          })
          .from(orgAiSettings)
          .where(forOrg(orgAiSettings, data.orgId))
          .limit(1),
        tx
          .select({ id: repo.id, fullName: repo.fullName })
          .from(repo)
          .where(and(forOrg(repo, data.orgId), eq(repo.enabled, true))),
      ]);

      const enabledIds = enabledRepos.map((row) => row.id);
      const repoNameById = new Map(enabledRepos.map((row) => [row.id, row.fullName]));
      const aiConfigured = Boolean(aiSettingsRows[0]);
      const aiVerified = Boolean(aiSettingsRows[0]?.verifiedAt);

      if (enabledIds.length === 0) {
        return {
          items: [],
          total: 0,
          page,
          pageSize,
          aiConfigured,
          aiVerified,
          missingAiKey: !aiVerified,
          repoOptions: [] as Array<{ id: string; fullName: string }>,
        };
      }

      const conditions = [forOrg(aiReviewRun, data.orgId), inArray(aiReviewRun.repoId, enabledIds)];
      if (data.repoId) conditions.push(eq(aiReviewRun.repoId, data.repoId));
      if (data.status && data.status !== "all") {
        conditions.push(eq(aiReviewRun.status, data.status));
      }

      const countRows = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(aiReviewRun)
        .where(and(...conditions));
      const total = Number(countRows[0]?.count ?? 0);
      const offset = (page - 1) * pageSize;

      const rows = await tx
        .select({
          id: aiReviewRun.id,
          repoId: aiReviewRun.repoId,
          pullRequestId: aiReviewRun.pullRequestId,
          pullNumber: aiReviewRun.pullNumber,
          headSha: aiReviewRun.headSha,
          status: aiReviewRun.status,
          outcome: aiReviewRun.outcome,
          summary: aiReviewRun.summary,
          findingCount: aiReviewRun.findingCount,
          trigger: aiReviewRun.trigger,
          error: aiReviewRun.error,
          skipReason: aiReviewRun.skipReason,
          promptTokens: aiReviewRun.promptTokens,
          completionTokens: aiReviewRun.completionTokens,
          estimatedCostUsd: aiReviewRun.estimatedCostUsd,
          startedAt: aiReviewRun.startedAt,
          completedAt: aiReviewRun.completedAt,
          createdAt: aiReviewRun.createdAt,
        })
        .from(aiReviewRun)
        .where(and(...conditions))
        .orderBy(desc(aiReviewRun.createdAt))
        .limit(pageSize)
        .offset(offset);

      const items = rows.map((row) => ({
        ...row,
        repoFullName: repoNameById.get(row.repoId) ?? row.repoId,
        durationMs: durationMs(row.startedAt, row.completedAt),
        isMissingAiKey:
          row.skipReason === "ai_key_unverified" ||
          (row.status === "skipped" && (row.error?.toLowerCase().includes("ai key") ?? false)),
      }));

      return {
        items,
        total,
        page,
        pageSize,
        aiConfigured,
        aiVerified,
        missingAiKey: !aiVerified,
        repoOptions: enabledRepos,
      };
    });
  });

export const getOrgCodeHealth = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");
    const db = getDb();

    return withOrgRls(db, data.orgId, async (tx) => {
      const enabledRepos = await tx
        .select({ id: repo.id, fullName: repo.fullName })
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.enabled, true)))
        .orderBy(repo.fullName);

      const items = [];
      for (const row of enabledRepos) {
        const snapshots = await tx
          .select({
            healthGrade: codeSnapshot.healthGrade,
            healthScore: codeSnapshot.healthScore,
            cycleCount: codeSnapshot.cycleCount,
            status: codeSnapshot.status,
            indexedAt: codeSnapshot.indexedAt,
          })
          .from(codeSnapshot)
          .where(and(forOrg(codeSnapshot, data.orgId), eq(codeSnapshot.repoId, row.id)))
          .orderBy(desc(codeSnapshot.indexedAt))
          .limit(1);
        const snap = snapshots[0];
        const cycleCount = snap?.cycleCount ?? 0;
        items.push({
          repoId: row.id,
          fullName: row.fullName,
          healthGrade: snap?.healthGrade ?? null,
          healthScore: snap?.healthScore ?? null,
          modularityScore: snap ? modularityScoreFromCycles(cycleCount) : null,
          cycleCount,
          status: snap?.status ?? null,
          indexedAt: snap?.indexedAt?.toISOString() ?? null,
        });
      }

      return { items };
    });
  });

export const getOrgPeople = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewAnalytics(membership.role) && !canViewRepos(membership.role)) {
      throw new Error("Forbidden");
    }
    const db = getDb();

    return withOrgRls(db, data.orgId, async (tx) => {
      const enabledRepos = await tx
        .select({ id: repo.id })
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.enabled, true)));
      const enabledIds = enabledRepos.map((row) => row.id);
      if (enabledIds.length === 0) {
        return {
          people: [] as Array<{
            login: string;
            reviews: number;
            prsAuthored: number;
            medianTurnaroundSeconds: number | null;
          }>,
        };
      }

      const [prs, reviews, metrics] = await Promise.all([
        tx
          .select({
            authorLogin: pullRequest.authorLogin,
            authorIsBot: pullRequest.authorIsBot,
          })
          .from(pullRequest)
          .where(and(forOrg(pullRequest, data.orgId), inArray(pullRequest.repoId, enabledIds))),
        tx
          .select({
            authorLogin: pullRequestReview.authorLogin,
            submittedAt: pullRequestReview.submittedAt,
            pullRequestId: pullRequestReview.pullRequestId,
          })
          .from(pullRequestReview)
          .where(
            and(
              forOrg(pullRequestReview, data.orgId),
              inArray(pullRequestReview.repoId, enabledIds),
            ),
          ),
        tx
          .select({
            authorLogin: pullRequestMetric.authorLogin,
            timeToFirstHumanReviewSeconds: pullRequestMetric.timeToFirstHumanReviewSeconds,
          })
          .from(pullRequestMetric)
          .where(
            and(
              forOrg(pullRequestMetric, data.orgId),
              inArray(pullRequestMetric.repoId, enabledIds),
            ),
          ),
      ]);

      const authored = new Map<string, number>();
      for (const pr of prs) {
        if (!pr.authorLogin || pr.authorIsBot) continue;
        const key = pr.authorLogin;
        authored.set(key, (authored.get(key) ?? 0) + 1);
      }

      const reviewLoad = new Map<string, number>();
      for (const review of reviews) {
        const login = review.authorLogin;
        if (!login) continue;
        const lower = login.toLowerCase();
        if (lower.includes("[bot]") || lower.includes("gitzmo")) continue;
        reviewLoad.set(login, (reviewLoad.get(login) ?? 0) + 1);
      }

      // Approximate turnaround: for reviewers, use time-to-first-human-review on PRs they reviewed.
      // Without per-reviewer latency stored, fall back to org median of first-human-review for authors.
      const authorTurnaround = new Map<string, number[]>();
      for (const metric of metrics) {
        if (!metric.authorLogin || metric.timeToFirstHumanReviewSeconds == null) continue;
        const list = authorTurnaround.get(metric.authorLogin) ?? [];
        list.push(metric.timeToFirstHumanReviewSeconds);
        authorTurnaround.set(metric.authorLogin, list);
      }

      // Build reviewer turnaround from reviews joined to PR ready time via metrics map is heavy;
      // use reviews count + PR authored + median of first-review latency for PRs they authored
      // and for reviewers use a global median of first human review when they have reviews.
      const allReviewLatencies = metrics
        .map((row) => row.timeToFirstHumanReviewSeconds)
        .filter((value): value is number => value != null);
      const globalMedian = median(allReviewLatencies);

      const logins = new Set<string>([...authored.keys(), ...reviewLoad.keys()]);
      const people = [...logins]
        .map((login) => {
          const authoredLatency = authorTurnaround.get(login);
          const reviewsCount = reviewLoad.get(login) ?? 0;
          return {
            login,
            reviews: reviewsCount,
            prsAuthored: authored.get(login) ?? 0,
            medianTurnaroundSeconds: authoredLatency?.length
              ? median(authoredLatency)
              : reviewsCount > 0
                ? globalMedian
                : null,
          };
        })
        .sort(
          (a, b) =>
            b.reviews - a.reviews ||
            b.prsAuthored - a.prsAuthored ||
            a.login.localeCompare(b.login),
        );

      return { people };
    });
  });
