import {
  type AnalyticsRangePreset,
  averageOrNull,
  buildAiUsageSeries,
  buildBugTrendSeries,
  buildChurnSeries,
  buildCiTrendSeries,
  buildContributorLeaderboard,
  buildHeatmapBuckets,
  buildNamedCounts,
  buildPrSizeDistribution,
  buildRepoComparisons,
  buildThroughputSeries,
  buildWorkflowStats,
  computeKnowledgeRisk,
  computeReviewerWorkload,
  dayKey,
  enumerateDays,
  parseFindingSeverities,
  resolveAnalyticsRange,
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
  aiReviewRun,
  analyticsDaily,
  analyticsSyncCursor,
  bugDetection,
  gitCommit,
  githubComment,
  pullRequest,
  pullRequestMetric,
  pullRequestReview,
  repo,
  workflowRun,
} from "@gitzmo/db/schema";
import { enqueueJob } from "@gitzmo/jobs";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, eq, gte, lte, or } from "drizzle-orm";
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

function inRange(value: Date | null | undefined, from: Date, to: Date): value is Date {
  return Boolean(value && value >= from && value <= to);
}

function durationSeconds(startedAt: Date | null, endedAt: Date | null): number | null {
  if (!startedAt || !endedAt) return null;
  const seconds = Math.round((endedAt.getTime() - startedAt.getTime()) / 1000);
  return seconds >= 0 ? seconds : null;
}

type AnalyticsDashboardInput = {
  orgId: string;
  repoId?: string;
  timeZone?: string;
  rangePreset?: AnalyticsRangePreset;
  from?: string;
  to?: string;
};

export const getAnalyticsDashboard = createServerFn({ method: "GET" })
  .validator((input: AnalyticsDashboardInput) => input)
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
    const range = resolveAnalyticsRange({
      preset: data.rangePreset,
      from: data.from,
      to: data.to,
    });
    const days = enumerateDays(range.fromDay, range.toDay);

    return withOrgRls(db, data.orgId, async (tx) => {
      const repoScope = data.repoId
        ? and(forOrg(repo, data.orgId), eq(repo.id, data.repoId))
        : forOrg(repo, data.orgId);
      const prScope = data.repoId
        ? and(forOrg(pullRequest, data.orgId), eq(pullRequest.repoId, data.repoId))
        : forOrg(pullRequest, data.orgId);
      const metricScope = data.repoId
        ? and(forOrg(pullRequestMetric, data.orgId), eq(pullRequestMetric.repoId, data.repoId))
        : forOrg(pullRequestMetric, data.orgId);
      const reviewScope = data.repoId
        ? and(forOrg(pullRequestReview, data.orgId), eq(pullRequestReview.repoId, data.repoId))
        : forOrg(pullRequestReview, data.orgId);
      const dailyScope = data.repoId
        ? and(forOrg(analyticsDaily, data.orgId), eq(analyticsDaily.repoId, data.repoId))
        : forOrg(analyticsDaily, data.orgId);
      const commitScope = data.repoId
        ? and(forOrg(gitCommit, data.orgId), eq(gitCommit.repoId, data.repoId))
        : forOrg(gitCommit, data.orgId);
      const commentScope = data.repoId
        ? and(forOrg(githubComment, data.orgId), eq(githubComment.repoId, data.repoId))
        : forOrg(githubComment, data.orgId);
      const workflowScope = data.repoId
        ? and(forOrg(workflowRun, data.orgId), eq(workflowRun.repoId, data.repoId))
        : forOrg(workflowRun, data.orgId);
      const aiScope = data.repoId
        ? and(forOrg(aiReviewRun, data.orgId), eq(aiReviewRun.repoId, data.repoId))
        : forOrg(aiReviewRun, data.orgId);
      const bugScope = data.repoId
        ? and(forOrg(bugDetection, data.orgId), eq(bugDetection.repoId, data.repoId))
        : forOrg(bugDetection, data.orgId);
      const cursorScope = data.repoId
        ? and(forOrg(analyticsSyncCursor, data.orgId), eq(analyticsSyncCursor.repoId, data.repoId))
        : forOrg(analyticsSyncCursor, data.orgId);

      const [
        openPrs,
        metrics,
        reviews,
        daily,
        cursors,
        repos,
        commits,
        comments,
        workflows,
        aiRuns,
        bugs,
      ] = await Promise.all([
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
            additions: pullRequest.additions,
            deletions: pullRequest.deletions,
            state: pullRequest.state,
            mergedAt: pullRequest.mergedAt,
            closedAt: pullRequest.closedAt,
          })
          .from(pullRequest)
          .where(prScope),
        tx.select().from(pullRequestMetric).where(metricScope),
        tx
          .select({
            authorLogin: pullRequestReview.authorLogin,
            submittedAt: pullRequestReview.submittedAt,
            repoId: pullRequestReview.repoId,
            pullRequestId: pullRequestReview.pullRequestId,
            state: pullRequestReview.state,
          })
          .from(pullRequestReview)
          .where(
            and(
              reviewScope,
              gte(pullRequestReview.submittedAt, range.from),
              lte(pullRequestReview.submittedAt, range.to),
            ),
          ),
        tx
          .select()
          .from(analyticsDaily)
          .where(
            and(
              dailyScope,
              gte(analyticsDaily.day, range.fromDay),
              lte(analyticsDaily.day, range.toDay),
            ),
          )
          .orderBy(analyticsDaily.day),
        tx.select().from(analyticsSyncCursor).where(cursorScope),
        tx
          .select({ id: repo.id, fullName: repo.fullName })
          .from(repo)
          .where(repoScope)
          .orderBy(repo.fullName),
        tx
          .select({
            authorLogin: gitCommit.authorLogin,
            authoredAt: gitCommit.authoredAt,
            repoId: gitCommit.repoId,
            message: gitCommit.message,
          })
          .from(gitCommit)
          .where(
            and(
              commitScope,
              gte(gitCommit.authoredAt, range.from),
              lte(gitCommit.authoredAt, range.to),
            ),
          ),
        tx
          .select({
            pullRequestId: githubComment.pullRequestId,
            authorLogin: githubComment.authorLogin,
            githubCreatedAt: githubComment.githubCreatedAt,
          })
          .from(githubComment)
          .where(
            and(
              commentScope,
              gte(githubComment.githubCreatedAt, range.from),
              lte(githubComment.githubCreatedAt, range.to),
            ),
          ),
        tx
          .select({
            name: workflowRun.name,
            conclusion: workflowRun.conclusion,
            headSha: workflowRun.headSha,
            githubCreatedAt: workflowRun.githubCreatedAt,
            githubUpdatedAt: workflowRun.githubUpdatedAt,
            repoId: workflowRun.repoId,
          })
          .from(workflowRun)
          .where(
            and(
              workflowScope,
              gte(workflowRun.githubCreatedAt, range.from),
              lte(workflowRun.githubCreatedAt, range.to),
            ),
          ),
        tx
          .select({
            outcome: aiReviewRun.outcome,
            findingCount: aiReviewRun.findingCount,
            findingsJson: aiReviewRun.findingsJson,
            estimatedCostUsd: aiReviewRun.estimatedCostUsd,
            promptTokens: aiReviewRun.promptTokens,
            completionTokens: aiReviewRun.completionTokens,
            createdAt: aiReviewRun.createdAt,
            status: aiReviewRun.status,
            repoId: aiReviewRun.repoId,
          })
          .from(aiReviewRun)
          .where(
            and(
              aiScope,
              gte(aiReviewRun.createdAt, range.from),
              lte(aiReviewRun.createdAt, range.to),
            ),
          ),
        tx
          .select({
            severity: bugDetection.severity,
            category: bugDetection.category,
            status: bugDetection.status,
            createdAt: bugDetection.createdAt,
            resolvedAt: bugDetection.resolvedAt,
            repoId: bugDetection.repoId,
          })
          .from(bugDetection)
          .where(
            and(
              bugScope,
              or(
                and(gte(bugDetection.createdAt, range.from), lte(bugDetection.createdAt, range.to)),
                and(
                  gte(bugDetection.resolvedAt, range.from),
                  lte(bugDetection.resolvedAt, range.to),
                ),
              ),
            ),
          ),
      ]);

      const allRepos = data.repoId
        ? repos
        : await tx
            .select({ id: repo.id, fullName: repo.fullName })
            .from(repo)
            .where(forOrg(repo, data.orgId))
            .orderBy(repo.fullName);

      const repoNameById = new Map(allRepos.map((row) => [row.id, row.fullName]));
      const bottleneckQueue = openPrs
        .filter((pr) => pr.state === "open" && !pr.draft)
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

      const metricsInRange = metrics.filter((row) => {
        const stamp = row.mergedAt ?? row.closedAt ?? row.readyAt ?? row.computedAt;
        return inRange(stamp, range.from, range.to);
      });

      const reviewSeconds = metricsInRange
        .map((row) => row.timeToFirstHumanReviewSeconds)
        .filter((value): value is number => value != null);
      const approvalSeconds = metricsInRange
        .map((row) => row.timeToFirstApprovalSeconds)
        .filter((value): value is number => value != null);
      const mergeSeconds = metricsInRange
        .map((row) => row.timeToMergeSeconds)
        .filter((value): value is number => value != null);

      const reviewSummary = summarizeLatency(reviewSeconds);
      const approvalSummary = summarizeLatency(approvalSeconds);
      const mergeSummary = summarizeLatency(mergeSeconds);

      const openedInRange = openPrs.filter((pr) =>
        inRange(pr.githubCreatedAt, range.from, range.to),
      );
      const mergedInRange = openPrs.filter((pr) => inRange(pr.mergedAt, range.from, range.to));
      const closedInRange = openPrs.filter(
        (pr) => !pr.mergedAt && inRange(pr.closedAt, range.from, range.to),
      );

      const heatmapEvents = [
        ...openedInRange.flatMap((pr) =>
          pr.githubCreatedAt ? [{ at: new Date(pr.githubCreatedAt), kind: "opened" as const }] : [],
        ),
        ...reviews.flatMap((review) =>
          review.submittedAt
            ? [{ at: new Date(review.submittedAt), kind: "reviewed" as const }]
            : [],
        ),
        ...commits.flatMap((commit) =>
          commit.authoredAt ? [{ at: new Date(commit.authoredAt), kind: "opened" as const }] : [],
        ),
      ];
      const heatmapGrid = buildHeatmapBuckets(heatmapEvents, timeZone);
      const heatmap = heatmapGrid.flatMap((row, weekday) =>
        row.map((value, hour) => ({ weekday, hour, value })),
      );

      const reviewCounts = new Map<string, number>();
      const reviewTurnaroundSeconds: number[] = [];
      for (const review of reviews) {
        if (!review.authorLogin) continue;
        reviewCounts.set(review.authorLogin, (reviewCounts.get(review.authorLogin) ?? 0) + 1);
      }
      for (const metric of metricsInRange) {
        if (metric.timeToFirstHumanReviewSeconds != null) {
          reviewTurnaroundSeconds.push(metric.timeToFirstHumanReviewSeconds);
        }
      }
      const workload = computeReviewerWorkload(
        [...reviewCounts.entries()].map(([reviewer, count]) => ({ reviewer, count })),
      );

      const openAssignedByReviewer = new Map<string, number>();
      // Open assigned stays 0 until requested reviewers are synced; keep the field for charts.
      const reviewerWorkload = workload.reviewers.map((row) => ({
        login: row.reviewer,
        reviews: row.count,
        openAssigned: openAssignedByReviewer.get(row.reviewer) ?? 0,
        share: row.share,
      }));

      const authorByMessage = commits.slice(0, 500).map((commit, index) => ({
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

      const dailyByDay = new Map<string, (typeof daily)[number]>();
      const dailyAgg = new Map<
        string,
        {
          day: string;
          prsOpened: number;
          prsMerged: number;
          prsClosed: number;
          additions: number;
          deletions: number;
          ciSuccesses: number;
          ciFailures: number;
          ciDurationSeconds: number;
          aiReviews: number;
          aiFindings: number;
          aiCostUsd: number;
          bugsOpened: number;
          bugsResolved: number;
          commitsCount: number;
          reviewsCount: number;
          commentsCount: number;
          activeContributors: number;
        }
      >();

      for (const row of daily) {
        dailyByDay.set(`${row.repoId}:${row.day}`, row);
        const existing = dailyAgg.get(row.day) ?? {
          day: row.day,
          prsOpened: 0,
          prsMerged: 0,
          prsClosed: 0,
          additions: 0,
          deletions: 0,
          ciSuccesses: 0,
          ciFailures: 0,
          ciDurationSeconds: 0,
          aiReviews: 0,
          aiFindings: 0,
          aiCostUsd: 0,
          bugsOpened: 0,
          bugsResolved: 0,
          commitsCount: 0,
          reviewsCount: 0,
          commentsCount: 0,
          activeContributors: 0,
        };
        existing.prsOpened += row.prsOpened;
        existing.prsMerged += row.prsMerged;
        existing.prsClosed += row.prsClosed;
        existing.additions += row.additions;
        existing.deletions += row.deletions;
        existing.ciSuccesses += row.ciSuccesses;
        existing.ciFailures += row.ciFailures;
        existing.ciDurationSeconds += row.ciDurationSeconds;
        existing.aiReviews += row.aiReviews;
        existing.aiFindings += row.aiFindings;
        existing.aiCostUsd += row.aiCostUsd;
        existing.bugsOpened += row.bugsOpened;
        existing.bugsResolved += row.bugsResolved;
        existing.commitsCount += row.commitsCount;
        existing.reviewsCount += row.reviewsCount;
        existing.commentsCount += row.commentsCount;
        existing.activeContributors += row.activeContributors;
        dailyAgg.set(row.day, existing);
      }

      // Fallback when rollups are sparse: derive opened/merged/closed from PR rows.
      for (const pr of openedInRange) {
        if (!pr.githubCreatedAt) continue;
        const day = dayKey(pr.githubCreatedAt);
        const existing = dailyAgg.get(day) ?? {
          day,
          prsOpened: 0,
          prsMerged: 0,
          prsClosed: 0,
          additions: 0,
          deletions: 0,
          ciSuccesses: 0,
          ciFailures: 0,
          ciDurationSeconds: 0,
          aiReviews: 0,
          aiFindings: 0,
          aiCostUsd: 0,
          bugsOpened: 0,
          bugsResolved: 0,
          commitsCount: 0,
          reviewsCount: 0,
          commentsCount: 0,
          activeContributors: 0,
        };
        if (!dailyByDay.has(`${pr.repoId}:${day}`)) {
          existing.prsOpened += 1;
          existing.additions += pr.additions ?? 0;
          existing.deletions += pr.deletions ?? 0;
        }
        dailyAgg.set(day, existing);
      }
      for (const pr of mergedInRange) {
        if (!pr.mergedAt) continue;
        const day = dayKey(pr.mergedAt);
        const existing = dailyAgg.get(day);
        if (!existing || dailyByDay.has(`${pr.repoId}:${day}`)) continue;
        existing.prsMerged += 1;
      }
      for (const pr of closedInRange) {
        if (!pr.closedAt) continue;
        const day = dayKey(pr.closedAt);
        const existing = dailyAgg.get(day);
        if (!existing || dailyByDay.has(`${pr.repoId}:${day}`)) continue;
        existing.prsClosed += 1;
      }

      const dailyRows = [...dailyAgg.values()];
      const throughput = buildThroughputSeries(days, dailyRows);
      const churn = buildChurnSeries(days, dailyRows);
      const ciTrend = buildCiTrendSeries(days, dailyRows);
      const aiUsage = buildAiUsageSeries(days, dailyRows);
      const bugTrend = buildBugTrendSeries(days, dailyRows);

      // Prefer live AI/bug series when available so charts work before re-rollup.
      const liveAiByDay = new Map<
        string,
        { day: string; aiReviews: number; aiFindings: number; aiCostUsd: number }
      >();
      for (const run of aiRuns) {
        const day = dayKey(run.createdAt);
        const row = liveAiByDay.get(day) ?? {
          day,
          aiReviews: 0,
          aiFindings: 0,
          aiCostUsd: 0,
        };
        row.aiReviews += 1;
        row.aiFindings += run.findingCount ?? 0;
        row.aiCostUsd += run.estimatedCostUsd ?? 0;
        liveAiByDay.set(day, row);
      }
      const aiUsageLive = buildAiUsageSeries(days, [...liveAiByDay.values()]);
      const aiUsageFinal = aiUsageLive.some(
        (point) => point.reviews > 0 || point.findings > 0 || point.costUsd > 0,
      )
        ? aiUsageLive
        : aiUsage;

      const liveBugByDay = new Map<
        string,
        { day: string; bugsOpened: number; bugsResolved: number }
      >();
      for (const bug of bugs) {
        if (inRange(bug.createdAt, range.from, range.to)) {
          const day = dayKey(bug.createdAt);
          const row = liveBugByDay.get(day) ?? { day, bugsOpened: 0, bugsResolved: 0 };
          row.bugsOpened += 1;
          liveBugByDay.set(day, row);
        }
        if (bug.resolvedAt && inRange(bug.resolvedAt, range.from, range.to)) {
          const day = dayKey(bug.resolvedAt);
          const row = liveBugByDay.get(day) ?? { day, bugsOpened: 0, bugsResolved: 0 };
          row.bugsResolved += 1;
          liveBugByDay.set(day, row);
        }
      }
      const bugTrendLive = buildBugTrendSeries(days, [...liveBugByDay.values()]);
      const bugTrendFinal = bugTrendLive.some((point) => point.opened > 0 || point.resolved > 0)
        ? bugTrendLive
        : bugTrend;

      const prSizeDistribution = buildPrSizeDistribution(
        metricsInRange.map((row) => ({
          additions: row.additions,
          deletions: row.deletions,
        })),
      );

      const commentsByPr = new Map<string, number>();
      for (const comment of comments) {
        if (!comment.pullRequestId) continue;
        commentsByPr.set(comment.pullRequestId, (commentsByPr.get(comment.pullRequestId) ?? 0) + 1);
      }
      const commentsPerPr = averageOrNull([...commentsByPr.values()]);

      const contributorLeaderboard = buildContributorLeaderboard({
        commits,
        openedPrs: openedInRange,
        mergedPrs: mergedInRange,
        reviews,
      });

      const workflowStats = buildWorkflowStats(
        workflows.map((run) => ({
          name: run.name,
          conclusion: run.conclusion,
          headSha: run.headSha,
          durationSeconds: durationSeconds(run.githubCreatedAt, run.githubUpdatedAt),
        })),
      );

      const aiVerdicts = buildNamedCounts(
        aiRuns.map((run) => run.outcome ?? (run.status === "failed" ? "failure" : run.status)),
      );
      const aiFindingSeverities = buildNamedCounts(
        aiRuns.flatMap((run) => parseFindingSeverities(run.findingsJson)),
      );
      const bugSeverities = buildNamedCounts(
        bugs
          .filter((bug) => inRange(bug.createdAt, range.from, range.to))
          .map((bug) => bug.severity),
      );
      const bugCategories = buildNamedCounts(
        bugs
          .filter((bug) => inRange(bug.createdAt, range.from, range.to))
          .map((bug) => bug.category),
      );

      const totalAiCostUsd = aiRuns.reduce((sum, run) => sum + (run.estimatedCostUsd ?? 0), 0);
      const totalPromptTokens = aiRuns.reduce((sum, run) => sum + (run.promptTokens ?? 0), 0);
      const totalCompletionTokens = aiRuns.reduce(
        (sum, run) => sum + (run.completionTokens ?? 0),
        0,
      );
      const ciTotals = ciTrend.reduce(
        (acc, point) => {
          acc.successes += point.successes;
          acc.failures += point.failures;
          return acc;
        },
        { successes: 0, failures: 0 },
      );
      const ciPassRate =
        ciTotals.successes + ciTotals.failures === 0
          ? null
          : ciTotals.successes / (ciTotals.successes + ciTotals.failures);
      const avgCiDurationSeconds = averageOrNull(
        ciTrend
          .map((point) => point.avgDurationSeconds)
          .filter((value): value is number => value != null),
      );

      const mergeSecondsByRepo = new Map<string, number[]>();
      for (const metric of metricsInRange) {
        if (metric.timeToMergeSeconds == null) continue;
        const list = mergeSecondsByRepo.get(metric.repoId) ?? [];
        list.push(metric.timeToMergeSeconds);
        mergeSecondsByRepo.set(metric.repoId, list);
      }

      const repoComparisonSource = allRepos.map((row) => {
        const repoDaily = daily.filter((item) => item.repoId === row.id);
        const mergeSummaryForRepo = summarizeLatency(mergeSecondsByRepo.get(row.id) ?? []);
        return {
          repoId: row.id,
          repoFullName: row.fullName,
          prsOpened: repoDaily.reduce((sum, item) => sum + item.prsOpened, 0),
          prsMerged: repoDaily.reduce((sum, item) => sum + item.prsMerged, 0),
          commits: repoDaily.reduce((sum, item) => sum + item.commitsCount, 0),
          ciSuccesses: repoDaily.reduce((sum, item) => sum + item.ciSuccesses, 0),
          ciFailures: repoDaily.reduce((sum, item) => sum + item.ciFailures, 0),
          aiReviews: repoDaily.reduce((sum, item) => sum + item.aiReviews, 0),
          bugsOpened: repoDaily.reduce((sum, item) => sum + item.bugsOpened, 0),
          medianMergeSeconds: mergeSummaryForRepo.median,
        };
      });

      // Live fallback for repo comparison when daily rollups are empty.
      if (repoComparisonSource.every((row) => row.prsOpened + row.prsMerged + row.commits === 0)) {
        for (const row of repoComparisonSource) {
          row.prsOpened = openedInRange.filter((pr) => pr.repoId === row.repoId).length;
          row.prsMerged = mergedInRange.filter((pr) => pr.repoId === row.repoId).length;
          row.commits = commits.filter((commit) => commit.repoId === row.repoId).length;
          row.aiReviews = aiRuns.filter((run) => run.repoId === row.repoId).length;
          row.bugsOpened = bugs.filter(
            (bug) => bug.repoId === row.repoId && inRange(bug.createdAt, range.from, range.to),
          ).length;
          const repoWorkflows = workflows.filter((run) => run.repoId === row.repoId);
          row.ciSuccesses = repoWorkflows.filter((run) => run.conclusion === "success").length;
          row.ciFailures = repoWorkflows.filter(
            (run) => run.conclusion === "failure" || run.conclusion === "timed_out",
          ).length;
        }
      }

      const repoComparisons = data.repoId ? [] : buildRepoComparisons(repoComparisonSource);

      const momentum = throughput.map((point) => ({
        date: point.date,
        merged: point.merged,
        opened: point.opened,
      }));

      const reviewTurnaround = summarizeLatency(reviewTurnaroundSeconds);

      return {
        range: {
          preset: range.preset,
          from: range.fromDay,
          to: range.toDay,
        },
        repos: allRepos.map((row) => ({ id: row.id, fullName: row.fullName })),
        selectedRepoId: data.repoId ?? null,
        bottleneckQueue,
        metrics: {
          timeToFirstReview: {
            medianMs: secondsToMs(reviewSummary.median),
            p90Ms: secondsToMs(reviewSummary.p90),
            count: reviewSummary.count,
          },
          timeToApproval: {
            medianMs: secondsToMs(approvalSummary.median),
            p90Ms: secondsToMs(approvalSummary.p90),
            count: approvalSummary.count,
          },
          timeToMerge: {
            medianMs: secondsToMs(mergeSummary.median),
            p90Ms: secondsToMs(mergeSummary.p90),
            count: mergeSummary.count,
          },
          reviewTurnaround: {
            medianMs: secondsToMs(reviewTurnaround.median),
            p90Ms: secondsToMs(reviewTurnaround.p90),
            count: reviewTurnaround.count,
          },
          prsOpened: openedInRange.length,
          prsMerged: mergedInRange.length,
          prsClosed: closedInRange.length,
          commentsPerPr,
          commentsTotal: comments.length,
          reviewsTotal: reviews.length,
          commitsTotal: commits.length,
          ciPassRate,
          avgCiDurationSeconds,
          aiReviews: aiRuns.length,
          aiFindings: aiRuns.reduce((sum, run) => sum + (run.findingCount ?? 0), 0),
          aiCostUsd: totalAiCostUsd,
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
          bugsOpened: bugs.filter((bug) => inRange(bug.createdAt, range.from, range.to)).length,
          bugsResolved: bugs.filter((bug) => inRange(bug.resolvedAt, range.from, range.to)).length,
          coveredFrom: coveredFrom?.toISOString() ?? null,
          coveredTo: coveredTo?.toISOString() ?? null,
          backfillStatus,
          backfillMessage: errored
            ? (cursors.find((cursor) => cursor.error)?.error ?? "Backfill failed")
            : null,
        },
        heatmap,
        reviewerWorkload,
        knowledgeRisk: {
          concentratedReviewer: workload.reviewers[0]?.reviewer ?? null,
          share: workload.topShare,
          note:
            knowledge.total > 0
              ? `${knowledge.singleAuthorFiles} of ${knowledge.total} sampled commit clusters have a single author.`
              : "Knowledge risk appears once commit and review history is backfilled.",
        },
        momentum,
        throughput,
        churn,
        ciTrend,
        aiUsage: aiUsageFinal,
        bugTrend: bugTrendFinal,
        prSizeDistribution,
        contributorLeaderboard,
        slowestWorkflows: workflowStats.slowest,
        flakiestWorkflows: workflowStats.flakiest,
        aiVerdicts,
        aiFindingSeverities,
        bugSeverities,
        bugCategories,
        repoComparisons,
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
