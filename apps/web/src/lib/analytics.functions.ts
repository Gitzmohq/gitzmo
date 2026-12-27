import {
  buildHeatmapBuckets,
  computeKnowledgeRisk,
  computeReviewerWorkload,
  summarizeLatency,
} from "@gitzmo/analytics";
import {
  canBackfillAnalytics,
  canViewAnalytics,
  principalFromMembership,
  requireOrgPermission,
} from "@gitzmo/auth";
import { forOrg, withOrgRls } from "@gitzmo/db";
import {
  analyticsDaily,
  analyticsSyncCursor,
  gitCommit,
  pullRequest,
  pullRequestMetric,
  pullRequestReview,
  repo,
} from "@gitzmo/db/schema";
import { enqueueJob } from "@gitzmo/jobs";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, desc, eq } from "drizzle-orm";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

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

function secondsToMs(value: number | null | undefined): number | null {
  if (value == null) return null;
  return value * 1000;
}

export const getAnalyticsDashboard = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId?: string; timeZone?: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewAnalytics(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: "check",
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "analytics", action: "view" },
      data.orgId,
    );

    const db = getDb();
    const timeZone = data.timeZone || "UTC";

    return withOrgRls(db, data.orgId, async (tx) => {
      const repoFilter = data.repoId
        ? and(forOrg(pullRequest, data.orgId), eq(pullRequest.repoId, data.repoId))
        : forOrg(pullRequest, data.orgId);
      const metricFilter = data.repoId
        ? and(forOrg(pullRequestMetric, data.orgId), eq(pullRequestMetric.repoId, data.repoId))
        : forOrg(pullRequestMetric, data.orgId);

      const [openPrs, metrics, reviews, daily, cursors, repos, commits] = await Promise.all([
        tx
          .select({
            id: pullRequest.id,
            number: pullRequest.number,
            title: pullRequest.title,
            repoId: pullRequest.repoId,
            authorLogin: pullRequest.authorLogin,
            githubCreatedAt: pullRequest.githubCreatedAt,
            htmlUrl: pullRequest.htmlUrl,
            draft: pullRequest.draft,
          })
          .from(pullRequest)
          .where(and(repoFilter, eq(pullRequest.state, "open"))),
        tx.select().from(pullRequestMetric).where(metricFilter),
        tx
          .select({
            authorLogin: pullRequestReview.authorLogin,
            submittedAt: pullRequestReview.submittedAt,
            repoId: pullRequestReview.repoId,
          })
          .from(pullRequestReview)
          .where(
            data.repoId
              ? and(
                  forOrg(pullRequestReview, data.orgId),
                  eq(pullRequestReview.repoId, data.repoId),
                )
              : forOrg(pullRequestReview, data.orgId),
          ),
        tx
          .select()
          .from(analyticsDaily)
          .where(
            data.repoId
              ? and(forOrg(analyticsDaily, data.orgId), eq(analyticsDaily.repoId, data.repoId))
              : forOrg(analyticsDaily, data.orgId),
          )
          .orderBy(desc(analyticsDaily.day))
          .limit(60),
        tx
          .select()
          .from(analyticsSyncCursor)
          .where(
            data.repoId
              ? and(
                  forOrg(analyticsSyncCursor, data.orgId),
                  eq(analyticsSyncCursor.repoId, data.repoId),
                )
              : forOrg(analyticsSyncCursor, data.orgId),
          ),
        tx
          .select({ id: repo.id, fullName: repo.fullName })
          .from(repo)
          .where(forOrg(repo, data.orgId)),
        tx
          .select({
            authorLogin: gitCommit.authorLogin,
            pathHint: gitCommit.message,
          })
          .from(gitCommit)
          .where(
            data.repoId
              ? and(forOrg(gitCommit, data.orgId), eq(gitCommit.repoId, data.repoId))
              : forOrg(gitCommit, data.orgId),
          )
          .limit(500),
      ]);

      const repoNameById = new Map(repos.map((row) => [row.id, row.fullName]));
      const bottleneckQueue = openPrs
        .filter((pr) => !pr.draft)
        .map((pr) => ({
          id: pr.id,
          number: pr.number,
          title: pr.title,
          repoId: pr.repoId,
          repoFullName: repoNameById.get(pr.repoId) ?? pr.repoId,
          authorLogin: pr.authorLogin,
          waitingSince: pr.githubCreatedAt,
          requestedReviewers: [] as string[],
          htmlUrl: pr.htmlUrl,
        }))
        .sort((a, b) => {
          const at = a.waitingSince ? new Date(a.waitingSince).getTime() : 0;
          const bt = b.waitingSince ? new Date(b.waitingSince).getTime() : 0;
          return at - bt;
        })
        .slice(0, 25);

      const reviewSeconds = metrics
        .map((row) => row.timeToFirstHumanReviewSeconds)
        .filter((value): value is number => value != null);
      const approvalSeconds = metrics
        .map((row) => row.timeToFirstApprovalSeconds)
        .filter((value): value is number => value != null);
      const mergeSeconds = metrics
        .map((row) => row.timeToMergeSeconds)
        .filter((value): value is number => value != null);

      const reviewSummary = summarizeLatency(reviewSeconds);
      const approvalSummary = summarizeLatency(approvalSeconds);
      const mergeSummary = summarizeLatency(mergeSeconds);

      const heatmapEvents = [
        ...openPrs
          .filter((pr) => pr.githubCreatedAt)
          .map((pr) => ({ at: new Date(pr.githubCreatedAt!), kind: "opened" as const })),
        ...reviews
          .filter((review) => review.submittedAt)
          .map((review) => ({ at: new Date(review.submittedAt!), kind: "reviewed" as const })),
      ];
      const heatmapGrid = buildHeatmapBuckets(heatmapEvents, timeZone);
      const heatmap = heatmapGrid.flatMap((row, weekday) =>
        row.map((value, hour) => ({ weekday, hour, value })),
      );

      const reviewCounts = new Map<string, number>();
      for (const review of reviews) {
        if (!review.authorLogin) continue;
        reviewCounts.set(review.authorLogin, (reviewCounts.get(review.authorLogin) ?? 0) + 1);
      }
      const workload = computeReviewerWorkload(
        [...reviewCounts.entries()].map(([reviewer, count]) => ({ reviewer, count })),
      );

      const authorByMessage = commits.map((commit, index) => ({
        path: `commit:${index}`,
        authors: commit.authorLogin ? [commit.authorLogin] : [],
      }));
      const knowledge = computeKnowledgeRisk(authorByMessage);

      const coveredFrom = cursors
        .map((cursor) => cursor.coveredFrom)
        .filter((value): value is Date => Boolean(value))
        .sort((a, b) => a.getTime() - b.getTime())[0];
      const coveredTo = cursors
        .map((cursor) => cursor.coveredTo)
        .filter((value): value is Date => Boolean(value))
        .sort((a, b) => b.getTime() - a.getTime())[0];
      const running = cursors.some((cursor) => cursor.status === "running");
      const errored = cursors.some((cursor) => cursor.status === "error");
      const backfillStatus = running
        ? ("running" as const)
        : errored
          ? ("error" as const)
          : coveredTo
            ? ("complete" as const)
            : metrics.length === 0
              ? ("needed" as const)
              : ("idle" as const);

      const momentum = [...daily].reverse().map((row) => ({
        date: row.day,
        merged: row.prsMerged,
        opened: row.prsOpened,
      }));

      return {
        bottleneckQueue,
        metrics: {
          timeToFirstReview: {
            medianMs: secondsToMs(reviewSummary.median),
            p90Ms: secondsToMs(reviewSummary.p90),
          },
          timeToApproval: {
            medianMs: secondsToMs(approvalSummary.median),
            p90Ms: secondsToMs(approvalSummary.p90),
          },
          timeToMerge: {
            medianMs: secondsToMs(mergeSummary.median),
            p90Ms: secondsToMs(mergeSummary.p90),
          },
          coveredFrom: coveredFrom?.toISOString() ?? null,
          coveredTo: coveredTo?.toISOString() ?? null,
          backfillStatus,
          backfillMessage: errored
            ? (cursors.find((cursor) => cursor.error)?.error ?? "Backfill failed")
            : null,
        },
        heatmap,
        reviewerWorkload: workload.reviewers.map((row) => ({
          login: row.reviewer,
          reviews: row.count,
          openAssigned: 0,
        })),
        knowledgeRisk: {
          concentratedReviewer: workload.reviewers[0]?.reviewer ?? null,
          share: workload.topShare,
          note:
            knowledge.total > 0
              ? `${knowledge.singleAuthorFiles} of ${knowledge.total} sampled commit clusters have a single author.`
              : "Knowledge risk appears once commit and review history is backfilled.",
        },
        momentum,
        canBackfill: canBackfillAnalytics(membership.role),
      };
    });
  });

export const triggerAnalyticsBackfill = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; repoId?: string; sinceDays?: number }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canBackfillAnalytics(membership.role)) throw new Error("Forbidden");
    const db = getDb();
    await enqueueJob(db, {
      name: "analytics.backfill",
      orgId: data.orgId,
      payload: {
        orgId: data.orgId,
        repoId: data.repoId,
        sinceDays: data.sinceDays ?? 180,
      },
    });
    return { ok: true as const };
  });
