import { createId } from "@gitzmo/core";
import { forOrg, withOrgRls } from "@gitzmo/db";
import {
  aiReviewRun,
  checkRun,
  githubInstallation,
  orgAiSettings,
  orgOverviewPreference,
  pullRequest,
  pullRequestReview,
  repo,
  workflowRun,
} from "@gitzmo/db/schema";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import {
  buildAiVerdicts,
  buildAuthorActivity,
  buildCiTrendSeries,
  buildFindingsSeverity,
  buildPrActivitySeries,
  buildTopRepos,
} from "#/features/org/overview-chart-data";
import {
  buildOverviewCatalog,
  type OverviewWidgetPreference,
  parseWidgetsJson,
  resolveOverviewLayout,
} from "#/features/org/overview-layout";
import { overviewWidgets } from "#/generated/features";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

async function loadOverviewWidgetDataLoaders() {
  return import("#/generated/overview-widgets.server");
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

const FAILING_CHECKS = new Set([
  "failure",
  "failing",
  "error",
  "cancelled",
  "canceled",
  "timed_out",
]);

function isFailingCheck(status: string | null | undefined): boolean {
  if (!status) return false;
  return FAILING_CHECKS.has(status);
}

export const getOrgOverview = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    const db = getDb();
    const featureCatalog = overviewWidgets.map((widget) => ({
      id: widget.id,
      label: widget.label,
    }));
    const catalog = buildOverviewCatalog(featureCatalog);

    const core = await withOrgRls(db, data.orgId, async (tx) => {
      const [installations, repos, aiSettingsRows, preferenceRows] = await Promise.all([
        tx
          .select({ id: githubInstallation.id })
          .from(githubInstallation)
          .where(
            and(forOrg(githubInstallation, data.orgId), isNull(githubInstallation.uninstalledAt)),
          ),
        tx
          .select({
            id: repo.id,
            fullName: repo.fullName,
            enabled: repo.enabled,
          })
          .from(repo)
          .where(forOrg(repo, data.orgId)),
        tx
          .select({
            id: orgAiSettings.id,
            verifiedAt: orgAiSettings.verifiedAt,
          })
          .from(orgAiSettings)
          .where(forOrg(orgAiSettings, data.orgId))
          .limit(1),
        tx
          .select({
            widgetsJson: orgOverviewPreference.widgetsJson,
          })
          .from(orgOverviewPreference)
          .where(
            and(
              forOrg(orgOverviewPreference, data.orgId),
              eq(orgOverviewPreference.userId, session.user.id),
            ),
          )
          .limit(1),
      ]);

      const enabledRepoIds = repos.filter((row) => row.enabled).map((row) => row.id);
      const repoNameById = new Map(repos.map((row) => [row.id, row.fullName]));

      const openPrs =
        enabledRepoIds.length === 0
          ? []
          : await tx
              .select({
                id: pullRequest.id,
                number: pullRequest.number,
                title: pullRequest.title,
                repoId: pullRequest.repoId,
                authorLogin: pullRequest.authorLogin,
                checksStatus: pullRequest.checksStatus,
                draft: pullRequest.draft,
                githubCreatedAt: pullRequest.githubCreatedAt,
                githubUpdatedAt: pullRequest.githubUpdatedAt,
              })
              .from(pullRequest)
              .where(
                and(
                  forOrg(pullRequest, data.orgId),
                  eq(pullRequest.state, "open"),
                  inArray(pullRequest.repoId, enabledRepoIds),
                ),
              )
              .orderBy(desc(pullRequest.githubUpdatedAt))
              .limit(100);

      const openPrIds = openPrs.map((pr) => pr.id);
      const approvedPrIds = new Set<string>();
      if (openPrIds.length > 0) {
        const approvals = await tx
          .select({
            pullRequestId: pullRequestReview.pullRequestId,
            state: pullRequestReview.state,
          })
          .from(pullRequestReview)
          .where(
            and(
              forOrg(pullRequestReview, data.orgId),
              inArray(pullRequestReview.pullRequestId, openPrIds),
            ),
          );
        for (const row of approvals) {
          if (row.state === "APPROVED" || row.state === "approved") {
            approvedPrIds.add(row.pullRequestId);
          }
        }
      }

      const needsAttention = openPrs
        .filter((pr) => !pr.draft)
        .filter((pr) => isFailingCheck(pr.checksStatus) || !approvedPrIds.has(pr.id))
        .slice(0, 12)
        .map((pr) => ({
          id: pr.id,
          number: pr.number,
          title: pr.title,
          repoId: pr.repoId,
          repoFullName: repoNameById.get(pr.repoId) ?? pr.repoId,
          authorLogin: pr.authorLogin,
          checksStatus: pr.checksStatus,
          reason: isFailingCheck(pr.checksStatus)
            ? ("failing_ci" as const)
            : ("awaiting_review" as const),
          age: pr.githubCreatedAt ?? pr.githubUpdatedAt,
        }));

      const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      const [
        recentAiReviews,
        chartAiReviews,
        recentPrWindow,
        recentHumanReviews,
        recentChecks,
        recentWorkflows,
      ] = await Promise.all([
        tx
          .select({
            id: aiReviewRun.id,
            repoId: aiReviewRun.repoId,
            pullNumber: aiReviewRun.pullNumber,
            status: aiReviewRun.status,
            outcome: aiReviewRun.outcome,
            findingCount: aiReviewRun.findingCount,
            createdAt: aiReviewRun.createdAt,
            completedAt: aiReviewRun.completedAt,
          })
          .from(aiReviewRun)
          .where(forOrg(aiReviewRun, data.orgId))
          .orderBy(desc(aiReviewRun.createdAt))
          .limit(8),
        tx
          .select({
            repoId: aiReviewRun.repoId,
            status: aiReviewRun.status,
            outcome: aiReviewRun.outcome,
            findingCount: aiReviewRun.findingCount,
            findingsJson: aiReviewRun.findingsJson,
            createdAt: aiReviewRun.createdAt,
          })
          .from(aiReviewRun)
          .where(and(forOrg(aiReviewRun, data.orgId), gte(aiReviewRun.createdAt, since)))
          .orderBy(desc(aiReviewRun.createdAt))
          .limit(400),
        enabledRepoIds.length === 0
          ? Promise.resolve(
              [] as Array<{
                id: string;
                repoId: string;
                authorLogin: string | null;
                githubCreatedAt: Date | null;
                mergedAt: Date | null;
              }>,
            )
          : tx
              .select({
                id: pullRequest.id,
                repoId: pullRequest.repoId,
                authorLogin: pullRequest.authorLogin,
                githubCreatedAt: pullRequest.githubCreatedAt,
                mergedAt: pullRequest.mergedAt,
              })
              .from(pullRequest)
              .where(
                and(
                  forOrg(pullRequest, data.orgId),
                  inArray(pullRequest.repoId, enabledRepoIds),
                  gte(pullRequest.githubUpdatedAt, since),
                ),
              )
              .orderBy(desc(pullRequest.githubUpdatedAt))
              .limit(400),
        tx
          .select({
            authorLogin: pullRequestReview.authorLogin,
            repoId: pullRequestReview.repoId,
            submittedAt: pullRequestReview.submittedAt,
          })
          .from(pullRequestReview)
          .where(
            and(forOrg(pullRequestReview, data.orgId), gte(pullRequestReview.updatedAt, since)),
          )
          .orderBy(desc(pullRequestReview.updatedAt))
          .limit(400),
        tx
          .select({
            id: checkRun.id,
            repoId: checkRun.repoId,
            name: checkRun.name,
            status: checkRun.status,
            conclusion: checkRun.conclusion,
            htmlUrl: checkRun.htmlUrl,
            completedAt: checkRun.completedAt,
            updatedAt: checkRun.updatedAt,
          })
          .from(checkRun)
          .where(and(forOrg(checkRun, data.orgId), gte(checkRun.updatedAt, since)))
          .orderBy(desc(checkRun.updatedAt))
          .limit(400),
        tx
          .select({
            id: workflowRun.id,
            repoId: workflowRun.repoId,
            name: workflowRun.name,
            status: workflowRun.status,
            conclusion: workflowRun.conclusion,
            htmlUrl: workflowRun.htmlUrl,
            githubUpdatedAt: workflowRun.githubUpdatedAt,
            updatedAt: workflowRun.updatedAt,
          })
          .from(workflowRun)
          .where(and(forOrg(workflowRun, data.orgId), gte(workflowRun.updatedAt, since)))
          .orderBy(desc(workflowRun.updatedAt))
          .limit(400),
      ]);

      const completedOutcomes = [
        ...recentChecks
          .filter((row) => row.status === "completed")
          .map((row) => ({
            repoId: row.repoId,
            conclusion: row.conclusion,
            htmlUrl: row.htmlUrl,
            label: row.name,
          })),
        ...recentWorkflows
          .filter((row) => row.status === "completed")
          .map((row) => ({
            repoId: row.repoId,
            conclusion: row.conclusion,
            htmlUrl: row.htmlUrl,
            label: row.name ?? "Workflow",
          })),
      ];

      const passed = completedOutcomes.filter(
        (row) => row.conclusion === "success" || row.conclusion === "neutral",
      ).length;
      const failedRows = completedOutcomes.filter((row) =>
        isFailingCheck(row.conclusion ?? undefined),
      );
      const totalCompleted = passed + failedRows.length;
      const passRate = totalCompleted === 0 ? null : Math.round((passed / totalCompleted) * 100);

      const failingByRepo = new Map<string, { count: number; sampleUrl: string | null }>();
      for (const row of failedRows) {
        const current = failingByRepo.get(row.repoId) ?? { count: 0, sampleUrl: null };
        current.count += 1;
        if (!current.sampleUrl && row.htmlUrl) current.sampleUrl = row.htmlUrl;
        failingByRepo.set(row.repoId, current);
      }

      const failingRepos = [...failingByRepo.entries()]
        .map(([repoId, info]) => ({
          repoId,
          repoFullName: repoNameById.get(repoId) ?? repoId,
          failingCount: info.count,
          htmlUrl: info.sampleUrl,
        }))
        .sort((a, b) => b.failingCount - a.failingCount)
        .slice(0, 6);

      const failingPrs = openPrs
        .filter((pr) => isFailingCheck(pr.checksStatus))
        .slice(0, 6)
        .map((pr) => ({
          id: pr.id,
          number: pr.number,
          title: pr.title,
          repoId: pr.repoId,
          repoFullName: repoNameById.get(pr.repoId) ?? pr.repoId,
        }));

      const layout = resolveOverviewLayout(
        parseWidgetsJson(preferenceRows[0]?.widgetsJson),
        catalog,
      );

      const charts = {
        prActivity: buildPrActivitySeries({
          days: 14,
          openedAt: recentPrWindow.map((row) => row.githubCreatedAt),
          mergedAt: recentPrWindow.map((row) => row.mergedAt),
          aiReviewAt: chartAiReviews.map((row) => row.createdAt),
        }),
        aiVerdicts: buildAiVerdicts(
          chartAiReviews.filter((row) => row.status === "completed").map((row) => row.outcome),
        ),
        ciTrend: buildCiTrendSeries({
          days: 14,
          events: [
            ...recentChecks.map((row) => ({
              at: row.completedAt ?? row.updatedAt,
              status: row.status,
              conclusion: row.conclusion,
            })),
            ...recentWorkflows.map((row) => ({
              at: row.githubUpdatedAt ?? row.updatedAt,
              status: row.status,
              conclusion: row.conclusion,
            })),
          ],
          isFailing: isFailingCheck,
        }),
        topRepos: buildTopRepos({
          repoNameById,
          prRepoIds: recentPrWindow.map((row) => row.repoId),
          reviewRepoIds: chartAiReviews.map((row) => row.repoId),
          findingRepoCounts: chartAiReviews.map((row) => ({
            repoId: row.repoId,
            findings: row.findingCount ?? 0,
          })),
        }),
        findingsSeverity: buildFindingsSeverity(chartAiReviews.map((row) => row.findingsJson)),
        authorActivity: buildAuthorActivity({
          prAuthors: recentPrWindow.map((row) => row.authorLogin),
          reviewAuthors: recentHumanReviews.map((row) => row.authorLogin),
        }),
      };

      return {
        installationCount: installations.length,
        repoCount: repos.length,
        enabledCount: enabledRepoIds.length,
        openPrCount: openPrs.filter((pr) => !pr.draft).length,
        setup: {
          hasInstallation: installations.length > 0,
          hasEnabledRepo: enabledRepoIds.length > 0,
          hasAiKey: Boolean(aiSettingsRows[0]),
        },
        needsAttention: needsAttention.map((item) => ({
          ...item,
          age: item.age?.toISOString?.() ?? item.age,
        })),
        recentAiReviews: recentAiReviews.map((run) => ({
          ...run,
          repoFullName: repoNameById.get(run.repoId) ?? run.repoId,
          createdAt: run.createdAt?.toISOString?.() ?? run.createdAt,
          completedAt: run.completedAt?.toISOString?.() ?? run.completedAt,
        })),
        ciHealth: {
          passRate,
          passed,
          failing: failedRows.length,
          sampleSize: totalCompleted,
          failingRepos,
          failingPrs,
        },
        charts,
        layout,
        catalog,
      };
    });

    const { overviewWidgetDataLoaders } = await loadOverviewWidgetDataLoaders();
    const featureData: Record<
      string,
      Record<string, string | number | boolean | null | object>
    > = {};
    for (const widget of overviewWidgetDataLoaders) {
      try {
        const widgetData = await widget.loadData(data.orgId);
        featureData[widget.id] = (widgetData ?? { empty: true }) as Record<
          string,
          string | number | boolean | null | object
        >;
      } catch (error) {
        featureData[widget.id] = {
          error: error instanceof Error ? error.message : "Unable to load widget",
        };
      }
    }

    return {
      ...core,
      featureData,
    };
  });

export const saveOverviewLayout = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; widgets: OverviewWidgetPreference[] }) => input)
  .handler(async ({ data }) => {
    const { session } = await requireSessionMembership(data.orgId);
    const db = getDb();
    const featureCatalog = overviewWidgets.map((widget) => ({
      id: widget.id,
      label: widget.label,
    }));
    const catalog = buildOverviewCatalog(featureCatalog);
    const layout = resolveOverviewLayout(data.widgets, catalog);

    await withOrgRls(db, data.orgId, async (tx) => {
      const existing = await tx
        .select({ id: orgOverviewPreference.id })
        .from(orgOverviewPreference)
        .where(
          and(
            forOrg(orgOverviewPreference, data.orgId),
            eq(orgOverviewPreference.userId, session.user.id),
          ),
        )
        .limit(1);

      const widgetsJson = JSON.stringify(layout);
      const now = new Date();
      if (existing[0]) {
        await tx
          .update(orgOverviewPreference)
          .set({ widgetsJson, updatedAt: now })
          .where(
            and(
              forOrg(orgOverviewPreference, data.orgId),
              eq(orgOverviewPreference.id, existing[0].id),
              eq(orgOverviewPreference.userId, session.user.id),
            ),
          );
      } else {
        await tx.insert(orgOverviewPreference).values({
          id: createId("ovp"),
          orgId: data.orgId,
          userId: session.user.id,
          widgetsJson,
          createdAt: now,
          updatedAt: now,
        });
      }
    });

    return { ok: true as const, layout };
  });
