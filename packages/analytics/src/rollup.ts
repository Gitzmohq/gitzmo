import { createId } from "@gitzmo/core";
import { forOrg, withOrgRls } from "@gitzmo/db";
import {
  analyticsDaily,
  checkRun,
  gitCommit,
  pullRequest,
  pullRequestEvent,
  pullRequestMetric,
  pullRequestReview,
  workflowRun,
} from "@gitzmo/db/schema";
import { and, eq, gte, lte } from "drizzle-orm";
import { isGitzmoAiReviewer } from "./bots";
import { computePrMetricFromEvents, isBotLogin } from "./metrics";

type Db = Parameters<typeof withOrgRls>[0];

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function rollupPullRequestMetric(options: {
  db: Db;
  orgId: string;
  repoId: string;
  pullRequestId: string;
  appSlug?: string;
}) {
  const appSlug = options.appSlug ?? "gitzmo-bot";
  await withOrgRls(options.db, options.orgId, async (tx) => {
    const prRows = await tx
      .select()
      .from(pullRequest)
      .where(
        and(
          forOrg(pullRequest, options.orgId),
          eq(pullRequest.id, options.pullRequestId),
          eq(pullRequest.repoId, options.repoId),
        ),
      )
      .limit(1);
    const pr = prRows[0];
    if (!pr) return;

    const [events, reviews, checks] = await Promise.all([
      tx
        .select()
        .from(pullRequestEvent)
        .where(
          and(forOrg(pullRequestEvent, options.orgId), eq(pullRequestEvent.pullRequestId, pr.id)),
        ),
      tx
        .select()
        .from(pullRequestReview)
        .where(
          and(forOrg(pullRequestReview, options.orgId), eq(pullRequestReview.pullRequestId, pr.id)),
        ),
      tx
        .select()
        .from(checkRun)
        .where(and(forOrg(checkRun, options.orgId), eq(checkRun.repoId, options.repoId))),
    ]);

    const relevantChecks = checks.filter(
      (check) => check.headSha && pr.headSha && check.headSha === pr.headSha,
    );
    const ciFailureCount = relevantChecks.filter((check) => {
      if (isGitzmoAiReviewer(check.name, appSlug)) return false;
      return check.conclusion === "failure" || check.conclusion === "timed_out";
    }).length;

    const computed = computePrMetricFromEvents({
      createdAt: pr.githubCreatedAt,
      mergedAt: pr.mergedAt,
      closedAt: pr.closedAt,
      authorLogin: pr.authorLogin,
      events: events.map((event) => ({
        eventType: event.eventType,
        actorLogin: event.actorLogin,
        occurredAt: event.occurredAt,
      })),
      reviews: reviews.map((review) => ({
        state: review.state,
        authorLogin: review.authorLogin,
        submittedAt: review.submittedAt,
      })),
      appSlug,
    });

    const existing = await tx
      .select()
      .from(pullRequestMetric)
      .where(
        and(forOrg(pullRequestMetric, options.orgId), eq(pullRequestMetric.pullRequestId, pr.id)),
      )
      .limit(1);

    const now = new Date();
    const values = {
      orgId: options.orgId,
      repoId: options.repoId,
      pullRequestId: pr.id,
      authorLogin: pr.authorLogin,
      authorIsBot: pr.authorIsBot || isBotLogin(pr.authorLogin),
      additions: pr.additions ?? 0,
      deletions: pr.deletions ?? 0,
      labelsJson: pr.labelsJson ?? "[]",
      readyAt: computed.readyAt,
      firstHumanReviewAt: computed.firstHumanReviewAt,
      firstApprovalAt: computed.firstApprovalAt,
      mergedAt: computed.mergedAt,
      closedAt: computed.closedAt,
      timeToFirstHumanReviewSeconds: computed.timeToFirstHumanReviewSeconds,
      timeToFirstApprovalSeconds: computed.timeToFirstApprovalSeconds,
      timeToMergeSeconds: computed.timeToMergeSeconds,
      humanReviewCount: computed.humanReviewCount,
      changesRequestedCount: computed.changesRequestedCount,
      botReviewCount: computed.botReviewCount,
      ciFailureCount,
      gitzmoAiReviewCount: computed.gitzmoAiReviewCount,
      computedAt: now,
      updatedAt: now,
    };

    if (existing[0]) {
      await tx
        .update(pullRequestMetric)
        .set(values)
        .where(eq(pullRequestMetric.id, existing[0].id));
    } else {
      await tx.insert(pullRequestMetric).values({
        id: createId("prmetric"),
        ...values,
        createdAt: now,
      });
    }
  });
}

export async function rollupAnalyticsDaily(options: {
  db: Db;
  orgId: string;
  repoId: string;
  from: Date;
  to: Date;
  appSlug?: string;
}) {
  const appSlug = options.appSlug ?? "gitzmo-bot";
  await withOrgRls(options.db, options.orgId, async (tx) => {
    const [prs, commits, workflows] = await Promise.all([
      tx
        .select()
        .from(pullRequest)
        .where(and(forOrg(pullRequest, options.orgId), eq(pullRequest.repoId, options.repoId))),
      tx
        .select()
        .from(gitCommit)
        .where(
          and(
            forOrg(gitCommit, options.orgId),
            eq(gitCommit.repoId, options.repoId),
            gte(gitCommit.authoredAt, options.from),
            lte(gitCommit.authoredAt, options.to),
          ),
        ),
      tx
        .select()
        .from(workflowRun)
        .where(
          and(
            forOrg(workflowRun, options.orgId),
            eq(workflowRun.repoId, options.repoId),
            gte(workflowRun.githubCreatedAt, options.from),
            lte(workflowRun.githubCreatedAt, options.to),
          ),
        ),
    ]);

    const byDay = new Map<
      string,
      {
        commitsCount: number;
        prsOpened: number;
        prsMerged: number;
        contributors: Set<string>;
        ciSuccesses: number;
        ciFailures: number;
        ciDurationSeconds: number;
      }
    >();

    function bucket(day: string) {
      let row = byDay.get(day);
      if (!row) {
        row = {
          commitsCount: 0,
          prsOpened: 0,
          prsMerged: 0,
          contributors: new Set(),
          ciSuccesses: 0,
          ciFailures: 0,
          ciDurationSeconds: 0,
        };
        byDay.set(day, row);
      }
      return row;
    }

    for (const commit of commits) {
      if (!commit.authoredAt) continue;
      const row = bucket(dayKey(commit.authoredAt));
      row.commitsCount += 1;
      if (commit.authorLogin && !isBotLogin(commit.authorLogin)) {
        row.contributors.add(commit.authorLogin.toLowerCase());
      }
    }

    for (const pr of prs) {
      if (
        pr.githubCreatedAt &&
        pr.githubCreatedAt >= options.from &&
        pr.githubCreatedAt <= options.to
      ) {
        const row = bucket(dayKey(pr.githubCreatedAt));
        row.prsOpened += 1;
        if (pr.authorLogin && !isBotLogin(pr.authorLogin) && !pr.authorIsBot) {
          row.contributors.add(pr.authorLogin.toLowerCase());
        }
      }
      if (pr.mergedAt && pr.mergedAt >= options.from && pr.mergedAt <= options.to) {
        const row = bucket(dayKey(pr.mergedAt));
        row.prsMerged += 1;
      }
    }

    for (const run of workflows) {
      if (!run.githubCreatedAt) continue;
      if (run.name && isGitzmoAiReviewer(run.name, appSlug)) continue;
      const row = bucket(dayKey(run.githubCreatedAt));
      if (run.conclusion === "success") row.ciSuccesses += 1;
      if (run.conclusion === "failure" || run.conclusion === "timed_out") row.ciFailures += 1;
      if (run.githubCreatedAt && run.githubUpdatedAt) {
        const seconds = Math.max(
          0,
          Math.round((run.githubUpdatedAt.getTime() - run.githubCreatedAt.getTime()) / 1000),
        );
        row.ciDurationSeconds += seconds;
      }
    }

    const now = new Date();
    for (const [day, row] of byDay) {
      const existing = await tx
        .select()
        .from(analyticsDaily)
        .where(
          and(
            forOrg(analyticsDaily, options.orgId),
            eq(analyticsDaily.repoId, options.repoId),
            eq(analyticsDaily.day, day),
          ),
        )
        .limit(1);

      const values = {
        commitsCount: row.commitsCount,
        prsOpened: row.prsOpened,
        prsMerged: row.prsMerged,
        activeContributors: row.contributors.size,
        ciSuccesses: row.ciSuccesses,
        ciFailures: row.ciFailures,
        ciDurationSeconds: row.ciDurationSeconds,
        updatedAt: now,
      };

      if (existing[0]) {
        await tx.update(analyticsDaily).set(values).where(eq(analyticsDaily.id, existing[0].id));
      } else {
        await tx.insert(analyticsDaily).values({
          id: createId("aday"),
          orgId: options.orgId,
          repoId: options.repoId,
          day,
          ...values,
          createdAt: now,
        });
      }
    }
  });
}

export async function rollupRepoAnalytics(
  db: Db,
  options: {
    orgId: string;
    repoId: string;
    pullRequestId?: string;
    sinceDays?: number;
    from?: Date;
    to?: Date;
    appSlug?: string;
  },
) {
  return rollupRepo({
    db,
    orgId: options.orgId,
    repoId: options.repoId,
    pullRequestId: options.pullRequestId,
    sinceDays:
      options.sinceDays ??
      (options.from && options.to
        ? Math.max(
            1,
            Math.ceil((options.to.getTime() - options.from.getTime()) / (24 * 60 * 60 * 1000)),
          )
        : undefined),
    appSlug: options.appSlug,
  });
}

export async function rollupRepo(options: {
  db: Db;
  orgId: string;
  repoId: string;
  pullRequestId?: string;
  sinceDays?: number;
  appSlug?: string;
}) {
  if (options.pullRequestId) {
    await rollupPullRequestMetric({
      db: options.db,
      orgId: options.orgId,
      repoId: options.repoId,
      pullRequestId: options.pullRequestId,
      appSlug: options.appSlug,
    });
  } else {
    await withOrgRls(options.db, options.orgId, async (tx) => {
      const prs = await tx
        .select({ id: pullRequest.id })
        .from(pullRequest)
        .where(and(forOrg(pullRequest, options.orgId), eq(pullRequest.repoId, options.repoId)));
      return prs;
    }).then(async (prs) => {
      for (const pr of prs) {
        await rollupPullRequestMetric({
          db: options.db,
          orgId: options.orgId,
          repoId: options.repoId,
          pullRequestId: pr.id,
          appSlug: options.appSlug,
        });
      }
    });
  }

  const sinceDays = options.sinceDays ?? 180;
  const to = new Date();
  const from = new Date(to.getTime() - sinceDays * 24 * 60 * 60 * 1000);
  await rollupAnalyticsDaily({
    db: options.db,
    orgId: options.orgId,
    repoId: options.repoId,
    from,
    to,
    appSlug: options.appSlug,
  });
}
