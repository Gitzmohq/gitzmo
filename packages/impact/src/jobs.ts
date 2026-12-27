import { type CodeDependencyEdge, loadLatestReadySnapshotEdges } from "@gitzmo/code-index";
import { createId } from "@gitzmo/core";
import { andForOrg, type Database, forOrg, withOrgRls } from "@gitzmo/db";
import {
  codeFileMetric,
  githubInstallation,
  pullRequest,
  pullRequestFile,
  pullRequestImpact,
  repo,
} from "@gitzmo/db/schema";
import {
  createInstallationOctokit,
  fetchPullRequestDiff,
  type GitHubAppConfig,
} from "@gitzmo/github";
import { type CodeImpactPayload, codeImpactPayloadSchema } from "@gitzmo/jobs";
import { and, eq, isNull } from "drizzle-orm";
import { computeBlastRadius, type OwnershipEntry } from "./blast-radius";
import { formatImpactSummaryForReview } from "./summary";

export { type CodeImpactPayload, codeImpactPayloadSchema } from "@gitzmo/jobs";

export type ImpactJobContext = {
  db: Database;
  payload: unknown;
  config?: GitHubAppConfig | null;
  kek?: unknown;
};

export type PrFileInput = {
  path: string;
  previousPath?: string;
  status: string;
  additions?: number | null;
  deletions?: number | null;
};

function splitFullName(fullName: string): { owner: string; name: string } {
  const [owner, name] = fullName.split("/");
  if (!owner || !name) throw new Error(`Invalid repo full_name: ${fullName}`);
  return { owner, name };
}

function mapGithubFileStatus(status?: string): string {
  switch (status) {
    case "added":
      return "added";
    case "removed":
      return "removed";
    case "renamed":
      return "renamed";
    default:
      return "modified";
  }
}

function changedPathsFromFiles(files: PrFileInput[]): string[] {
  const paths = new Set<string>();
  for (const file of files) {
    paths.add(file.path);
    if (file.previousPath) paths.add(file.previousPath);
  }
  return [...paths];
}

function mergeEdges(...lists: CodeDependencyEdge[][]): CodeDependencyEdge[] {
  const seen = new Set<string>();
  const out: CodeDependencyEdge[] = [];
  for (const list of lists) {
    for (const edge of list) {
      const key = `${edge.sourcePath}\0${edge.targetPath}\0${edge.typeOnly ? 1 : 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(edge);
    }
  }
  return out;
}

async function loadOwnership(
  tx: Parameters<Parameters<typeof withOrgRls>[2]>[0],
  orgId: string,
  snapshotId: string,
  paths: string[],
): Promise<Map<string, OwnershipEntry[]>> {
  const map = new Map<string, OwnershipEntry[]>();
  if (paths.length === 0) return map;

  const rows = await tx
    .select({
      path: codeFileMetric.path,
      topAuthorsJson: codeFileMetric.topAuthorsJson,
    })
    .from(codeFileMetric)
    .where(andForOrg(codeFileMetric, orgId, eq(codeFileMetric.snapshotId, snapshotId)));

  const want = new Set(paths);
  for (const row of rows) {
    if (!want.has(row.path)) continue;
    const authors = row.topAuthorsJson as Array<{
      login?: string;
      commits?: number;
      name?: string;
      count?: number;
    }> | null;
    if (!authors?.length) continue;
    const parsed: OwnershipEntry[] = [];
    for (const author of authors) {
      const login = author.login ?? author.name;
      if (!login) continue;
      parsed.push({ login, commits: author.commits ?? author.count ?? 0 });
    }
    if (parsed.length > 0) map.set(row.path, parsed);
  }
  return map;
}

async function persistImpactError(
  tx: Parameters<Parameters<typeof withOrgRls>[2]>[0],
  values: {
    orgId: string;
    repoId: string;
    pullRequestId: string;
    headSha: string;
    baseSha?: string;
    message: string;
  },
) {
  const now = new Date();
  await tx
    .insert(pullRequestImpact)
    .values({
      id: createId("pri"),
      orgId: values.orgId,
      repoId: values.repoId,
      pullRequestId: values.pullRequestId,
      headSha: values.headSha,
      baseSha: values.baseSha ?? null,
      status: "error",
      error: values.message,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [pullRequestImpact.pullRequestId, pullRequestImpact.headSha],
      set: {
        status: "error",
        error: values.message,
        updatedAt: now,
      },
    });
}

export async function runCodeImpactJob(options: ImpactJobContext) {
  const payload = codeImpactPayloadSchema.parse(options.payload);

  return withOrgRls(options.db, payload.orgId, async (tx) => {
    const repos = await tx
      .select()
      .from(repo)
      .where(and(forOrg(repo, payload.orgId), eq(repo.id, payload.repoId)))
      .limit(1);
    const repoRow = repos[0];
    if (!repoRow) throw new Error("Repository not found");

    let pullRequestId = payload.pullRequestId;
    if (!pullRequestId) {
      const prs = await tx
        .select({ id: pullRequest.id })
        .from(pullRequest)
        .where(
          and(
            forOrg(pullRequest, payload.orgId),
            eq(pullRequest.repoId, payload.repoId),
            eq(pullRequest.number, payload.pullNumber),
          ),
        )
        .limit(1);
      pullRequestId = prs[0]?.id;
    }
    if (!pullRequestId) throw new Error("Pull request not found");

    const snapshot = await loadLatestReadySnapshotEdges(tx, payload.orgId, payload.repoId);
    if (!snapshot) {
      await persistImpactError(tx, {
        orgId: payload.orgId,
        repoId: payload.repoId,
        pullRequestId,
        headSha: payload.headSha,
        baseSha: payload.baseSha,
        message: "No ready code snapshot for this repository yet. Run code index first.",
      });
      return { ok: false as const, reason: "no_snapshot" as const };
    }

    let prFiles: PrFileInput[] = [];
    if (options.config && repoRow.installationId) {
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
        const octokit = createInstallationOctokit(
          options.config,
          Number(installation.installationId),
        );
        const remote = await fetchPullRequestDiff(octokit, {
          owner,
          repo: name,
          pullNumber: payload.pullNumber,
        });
        prFiles = remote.map((f) => ({
          path: f.path,
          previousPath: f.previousPath,
          status: mapGithubFileStatus(f.status),
          additions: null,
          deletions: null,
        }));
      }
    }

    if (prFiles.length === 0) {
      await persistImpactError(tx, {
        orgId: payload.orgId,
        repoId: payload.repoId,
        pullRequestId,
        headSha: payload.headSha,
        baseSha: payload.baseSha,
        message: "Could not load pull request files from GitHub.",
      });
      return { ok: false as const, reason: "no_pr_files" as const };
    }

    const changedPaths = changedPathsFromFiles(prFiles);
    const baseEdges = snapshot.edges;
    const unionEdges = mergeEdges(baseEdges);

    const ownership = await loadOwnership(tx, payload.orgId, snapshot.snapshotId, changedPaths);

    const impact = computeBlastRadius({
      changedPaths,
      edges: unionEdges,
      baseEdges,
      headEdges: unionEdges,
      ownership,
    });

    const now = new Date();
    for (const file of prFiles) {
      await tx
        .insert(pullRequestFile)
        .values({
          id: createId("prf"),
          orgId: payload.orgId,
          repoId: payload.repoId,
          pullRequestId,
          headSha: payload.headSha,
          path: file.path,
          previousPath: file.previousPath ?? null,
          status: file.status,
          additions: file.additions ?? null,
          deletions: file.deletions ?? null,
        })
        .onConflictDoUpdate({
          target: [pullRequestFile.pullRequestId, pullRequestFile.headSha, pullRequestFile.path],
          set: {
            previousPath: file.previousPath ?? null,
            status: file.status,
            additions: file.additions ?? null,
            deletions: file.deletions ?? null,
          },
        });
    }

    await tx
      .insert(pullRequestImpact)
      .values({
        id: createId("pri"),
        orgId: payload.orgId,
        repoId: payload.repoId,
        pullRequestId,
        headSha: payload.headSha,
        baseSha: payload.baseSha ?? snapshot.commitSha,
        snapshotId: snapshot.snapshotId,
        status: "ready",
        riskLevel: impact.riskLevel,
        summaryJson: {
          summary: impact.summary,
          text: formatImpactSummaryForReview(impact),
        },
        affectedFilesJson: { hop1: impact.hop1, hop2: impact.hop2 },
        newCyclesJson: impact.newCycles,
        affectedTestsJson: impact.affectedTests,
        suggestedReviewersJson: impact.suggestedReviewers,
        computedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [pullRequestImpact.pullRequestId, pullRequestImpact.headSha],
        set: {
          baseSha: payload.baseSha ?? snapshot.commitSha,
          snapshotId: snapshot.snapshotId,
          status: "ready",
          riskLevel: impact.riskLevel,
          summaryJson: {
            summary: impact.summary,
            text: formatImpactSummaryForReview(impact),
          },
          affectedFilesJson: { hop1: impact.hop1, hop2: impact.hop2 },
          newCyclesJson: impact.newCycles,
          affectedTestsJson: impact.affectedTests,
          suggestedReviewersJson: impact.suggestedReviewers,
          error: null,
          computedAt: now,
          updatedAt: now,
        },
      });

    return { ok: true as const, pullRequestId, impact };
  });
}

export async function handleCodeImpactJob(name: string, options: ImpactJobContext) {
  if (name === "code.impact") return runCodeImpactJob(options);
  throw new Error(`Unknown impact job: ${name}`);
}

export const handleImpactJob = handleCodeImpactJob;
