import {
  type AiProviderId,
  filterIgnoredFiles,
  isAiProviderId,
  reviewDiffWithCredentials,
} from "@gitzmo/ai";
import { createId } from "@gitzmo/core";
import { decryptString, type KeyEncryptionKey, parseEncryptedBlob } from "@gitzmo/crypto";
import { forOrg, withOrgRls } from "@gitzmo/db";
import {
  aiReviewRun,
  githubInstallation,
  orgAiSettings,
  pullRequest,
  pullRequestImpact,
  repo,
  repoReviewSettings,
} from "@gitzmo/db/schema";
import {
  createInstallationOctokit,
  fetchPullRequestDiff,
  type GitHubAppConfig,
  getInstallationToken,
  postNeutralCheckRun,
  postPullRequestReview,
  settingsFromRow,
  startReviewCheckRun,
} from "@gitzmo/github";
import type { ReviewRunPayload } from "@gitzmo/jobs";
import { createConsoleLogger } from "@gitzmo/observability";
import { and, eq, isNull } from "drizzle-orm";

const log = createConsoleLogger("worker.review");

function splitFullName(fullName: string): { owner: string; name: string } {
  const [owner, name] = fullName.split("/");
  if (!owner || !name) throw new Error(`Invalid repo full_name: ${fullName}`);
  return { owner, name };
}

export async function runReviewJob(options: {
  db: any;
  config: GitHubAppConfig;
  kek: KeyEncryptionKey | null;
  payload: ReviewRunPayload;
}) {
  const { db, config, kek, payload } = options;
  if (!kek) {
    throw new Error("GITZMO_KEK is required to decrypt org AI API keys");
  }

  return withOrgRls(db, payload.orgId, async (tx) => {
    const repos = await tx
      .select()
      .from(repo)
      .where(and(forOrg(repo, payload.orgId), eq(repo.id, payload.repoId)))
      .limit(1);
    const repoRow = repos[0];
    if (!repoRow) throw new Error("Repository not found");
    if (!repoRow.enabled) {
      return { ok: true as const, skipped: "repo_disabled" as const };
    }

    const prs = await tx
      .select()
      .from(pullRequest)
      .where(
        and(
          forOrg(pullRequest, payload.orgId),
          eq(pullRequest.repoId, payload.repoId),
          eq(pullRequest.number, payload.pullNumber),
        ),
      )
      .limit(1);
    const prRow = prs[0];
    if (!prRow) throw new Error("Pull request not found");

    const settingRows = await tx
      .select()
      .from(repoReviewSettings)
      .where(
        and(
          forOrg(repoReviewSettings, payload.orgId),
          eq(repoReviewSettings.repoId, payload.repoId),
        ),
      )
      .limit(1);
    const settings = settingsFromRow(settingRows[0] ?? null);
    if (!settings.enabled) {
      return { ok: true as const, skipped: "reviews_disabled" as const };
    }
    if (prRow.draft && !settings.reviewDrafts && payload.trigger === "webhook") {
      return { ok: true as const, skipped: "draft" as const };
    }

    const aiRows = await tx
      .select()
      .from(orgAiSettings)
      .where(forOrg(orgAiSettings, payload.orgId))
      .limit(1);
    const aiRow = aiRows[0];
    if (!aiRow?.verifiedAt) {
      log.info("skipping review: no verified AI key", {
        orgId: payload.orgId,
        repoId: payload.repoId,
        pullNumber: payload.pullNumber,
        hasSettings: Boolean(aiRow),
      });

      const now = new Date();
      const reviewRunId = payload.reviewRunId ?? createId("airev");
      const skipError =
        "AI key missing or unverified. Add and test a key under Settings → AI before reviews can run.";
      if (!payload.reviewRunId) {
        await tx.insert(aiReviewRun).values({
          id: reviewRunId,
          orgId: payload.orgId,
          repoId: payload.repoId,
          pullRequestId: prRow.id,
          pullNumber: payload.pullNumber,
          headSha: payload.headSha,
          status: "skipped",
          outcome: "neutral",
          summary: "Review skipped: no verified AI key.",
          trigger: payload.trigger,
          error: skipError,
          skipReason: "ai_key_unverified",
          startedAt: now,
          completedAt: now,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await tx
          .update(aiReviewRun)
          .set({
            status: "skipped",
            outcome: "neutral",
            summary: "Review skipped: no verified AI key.",
            error: skipError,
            skipReason: "ai_key_unverified",
            completedAt: now,
            updatedAt: now,
          })
          .where(and(forOrg(aiReviewRun, payload.orgId), eq(aiReviewRun.id, reviewRunId)));
      }

      // Best-effort neutral check so admins see why reviews did not run.
      if (repoRow.installationId) {
        try {
          const installations = await tx
            .select()
            .from(githubInstallation)
            .where(
              and(
                forOrg(githubInstallation, payload.orgId),
                eq(githubInstallation.id, repoRow.installationId),
                isNull(githubInstallation.uninstalledAt),
              ),
            )
            .limit(1);
          const installation = installations[0];
          if (installation) {
            const { owner, name } = splitFullName(repoRow.fullName);
            const octokit = createInstallationOctokit(config, Number(installation.installationId));
            await postNeutralCheckRun(octokit, {
              owner,
              repo: name,
              headSha: payload.headSha,
              title: "AI key required",
              summary:
                "Gitzmo AI reviews are paused because this workspace has no verified AI key. Add and test a key under Settings → AI.",
            });
          }
        } catch (error) {
          log.info("could not post neutral missing-key check", {
            orgId: payload.orgId,
            repoId: payload.repoId,
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }

      return {
        ok: true as const,
        skipped: "ai_key_unverified" as const,
        reviewRunId,
      };
    }
    if (!isAiProviderId(aiRow.provider)) {
      throw new Error(`Unsupported AI provider: ${aiRow.provider}`);
    }

    let apiKey: string;
    try {
      apiKey = decryptString(parseEncryptedBlob(aiRow.encryptedApiKey), kek);
    } catch {
      throw new Error("Failed to decrypt organization AI API key");
    }

    if (!repoRow.installationId) {
      throw new Error("Repository is not linked to a GitHub installation");
    }
    const installations = await tx
      .select()
      .from(githubInstallation)
      .where(
        and(
          forOrg(githubInstallation, payload.orgId),
          eq(githubInstallation.id, repoRow.installationId),
          isNull(githubInstallation.uninstalledAt),
        ),
      )
      .limit(1);
    const installation = installations[0];
    if (!installation) throw new Error("GitHub installation missing");

    const now = new Date();
    const reviewRunId = payload.reviewRunId ?? createId("airev");
    if (!payload.reviewRunId) {
      await tx.insert(aiReviewRun).values({
        id: reviewRunId,
        orgId: payload.orgId,
        repoId: payload.repoId,
        pullRequestId: prRow.id,
        pullNumber: payload.pullNumber,
        headSha: payload.headSha,
        status: "running",
        trigger: payload.trigger,
        startedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await tx
        .update(aiReviewRun)
        .set({ status: "running", startedAt: now, updatedAt: now, error: null })
        .where(and(forOrg(aiReviewRun, payload.orgId), eq(aiReviewRun.id, reviewRunId)));
    }

    const tokenResult = await getInstallationToken({
      config,
      installationId: installation.installationId,
      cached: {
        encryptedToken: installation.encryptedToken,
        tokenExpiresAt: installation.tokenExpiresAt,
        tokenKekId: installation.tokenKekId,
      },
      kek,
    });
    if (tokenResult.encrypted) {
      await tx
        .update(githubInstallation)
        .set({
          encryptedToken: tokenResult.encrypted.blob,
          tokenExpiresAt: tokenResult.encrypted.expiresAt,
          tokenKekId: tokenResult.encrypted.kekId,
          updatedAt: new Date(),
        })
        .where(eq(githubInstallation.id, installation.id));
    }

    const octokit = createInstallationOctokit(config, Number(installation.installationId));
    // Prefer token-backed client from auth-app; createInstallationOctokit already uses installation auth.
    const { owner, name } = splitFullName(repoRow.fullName);

    let checkRunGithubId: string | null = null;
    try {
      checkRunGithubId = await startReviewCheckRun(octokit, {
        owner,
        repo: name,
        headSha: payload.headSha,
      });
      await tx
        .update(aiReviewRun)
        .set({ checkRunGithubId, updatedAt: new Date() })
        .where(eq(aiReviewRun.id, reviewRunId));

      const files = await fetchPullRequestDiff(octokit, {
        owner,
        repo: name,
        pullNumber: payload.pullNumber,
      });
      const filtered = filterIgnoredFiles(files, settings.ignorePaths);

      let blastRadiusSummary: string | undefined;
      let impactSummary:
        | {
            changedFiles?: string[];
            directDependents?: string[];
            hop2Dependents?: string[];
            newCycles?: string[][];
            affectedTests?: string[];
          }
        | undefined;
      try {
        const impactRows = await tx
          .select()
          .from(pullRequestImpact)
          .where(
            and(
              forOrg(pullRequestImpact, payload.orgId),
              eq(pullRequestImpact.pullRequestId, prRow.id),
              eq(pullRequestImpact.headSha, payload.headSha),
              eq(pullRequestImpact.status, "ready"),
            ),
          )
          .limit(1);
        const impact = impactRows[0];
        const summary = impact?.summaryJson;
        if (summary && typeof summary === "object" && summary !== null) {
          const record = summary as { summary?: unknown; text?: unknown };
          const text =
            typeof record.text === "string"
              ? record.text
              : typeof record.summary === "string"
                ? record.summary
                : null;
          if (text?.trim()) blastRadiusSummary = text.trim();
        } else if (typeof summary === "string" && summary.trim()) {
          blastRadiusSummary = summary.trim();
        }

        const affected = impact?.affectedFilesJson as
          | { hop1?: unknown; hop2?: unknown }
          | null
          | undefined;
        const hop1 = Array.isArray(affected?.hop1)
          ? affected.hop1.filter((item): item is string => typeof item === "string")
          : [];
        const hop2 = Array.isArray(affected?.hop2)
          ? affected.hop2.filter((item): item is string => typeof item === "string")
          : [];
        const newCycles = Array.isArray(impact?.newCyclesJson)
          ? (impact.newCyclesJson as unknown[]).filter(
              (cycle): cycle is string[] =>
                Array.isArray(cycle) && cycle.every((item) => typeof item === "string"),
            )
          : [];
        const affectedTests = Array.isArray(impact?.affectedTestsJson)
          ? (impact.affectedTestsJson as unknown[]).filter(
              (item): item is string => typeof item === "string",
            )
          : [];
        const changedFiles = filtered.map((file) => file.path);
        if (hop1.length || hop2.length || newCycles.length || affectedTests.length) {
          impactSummary = {
            changedFiles,
            directDependents: hop1,
            hop2Dependents: hop2,
            newCycles,
            affectedTests,
          };
        }
      } catch {
        // Impact is optional; reviews proceed without it.
      }

      const result = await reviewDiffWithCredentials(
        {
          provider: aiRow.provider as AiProviderId,
          model: aiRow.model,
          apiKey,
          baseUrl: aiRow.baseUrl,
        },
        {
          title: prRow.title,
          baseRef: prRow.baseRef ?? undefined,
          headRef: prRow.headRef ?? undefined,
          strictness: settings.strictness,
          files: filtered.map((f) => ({
            path: f.path,
            patch: f.patch,
            status: f.status,
          })),
          ...(blastRadiusSummary ? { blastRadiusSummary } : {}),
          ...(impactSummary ? { impactSummary } : {}),
        },
      );

      // Never log apiKey / credentials, only counts and outcome.
      log.info("review completed", {
        orgId: payload.orgId,
        repoId: payload.repoId,
        pullNumber: payload.pullNumber,
        findings: result.findings.length,
        outcome: result.outcome,
      });

      const posted = await postPullRequestReview(octokit, {
        owner,
        repo: name,
        pullNumber: payload.pullNumber,
        headSha: payload.headSha,
        summary: result.summary,
        findings: result.findings,
        outcome: result.outcome,
        checkRunGithubId,
      });

      await tx
        .update(aiReviewRun)
        .set({
          status: "completed",
          outcome: result.outcome,
          summary: result.summary,
          findingsJson: JSON.stringify(result.findings),
          findingCount: result.findings.length,
          checkRunGithubId: posted.checkRunGithubId,
          completedAt: new Date(),
          updatedAt: new Date(),
          error: null,
        })
        .where(eq(aiReviewRun.id, reviewRunId));

      return { ok: true as const, reviewRunId, outcome: result.outcome };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await tx
        .update(aiReviewRun)
        .set({
          status: "failed",
          error: message.slice(0, 2000),
          completedAt: new Date(),
          updatedAt: new Date(),
          checkRunGithubId,
        })
        .where(eq(aiReviewRun.id, reviewRunId));

      if (checkRunGithubId) {
        try {
          await postPullRequestReview(octokit, {
            owner,
            repo: name,
            pullNumber: payload.pullNumber,
            headSha: payload.headSha,
            summary: `Gitzmo AI review failed: ${message}`,
            findings: [],
            outcome: "neutral",
            checkRunGithubId,
          });
        } catch {
          // Best-effort check failure update.
        }
      }
      throw error;
    }
  });
}
