import { type AiProviderId, isAiProviderId } from "@gitzmo/ai";
import { decryptString, type KeyEncryptionKey, parseEncryptedBlob } from "@gitzmo/crypto";
import { type Database, forOrg, withOrgRls } from "@gitzmo/db";
import {
  codeDependency,
  codeFileMetric,
  codeSnapshot,
  githubInstallation,
  orgAiSettings,
  pullRequest,
  pullRequestFile,
  repo,
} from "@gitzmo/db/schema";
import { createInstallationOctokit, type GitHubAppConfig } from "@gitzmo/github";
import { codeBugscanPayloadSchema } from "@gitzmo/jobs";
import { and, desc, eq, inArray } from "drizzle-orm";
import { MAX_FILE_SNIPPET_CHARS, MAX_SCAN_FILES } from "./constants";
import { detectBugsWithAi } from "./detect";
import { gateBugFindings } from "./evidence";
import type { BugScanPromptEdge, BugScanPromptFile } from "./prompt";
import { insertAcceptedFindings } from "./store";

export { type CodeBugscanPayload, codeBugscanPayloadSchema } from "@gitzmo/jobs";

export type BugScanJobContext = {
  db: Database;
  payload: unknown;
  config?: GitHubAppConfig | null;
  kek?: KeyEncryptionKey | null;
};

function splitFullName(fullName: string): { owner: string; name: string } {
  const [owner, name] = fullName.split("/");
  if (!owner || !name) throw new Error(`Invalid repo full_name: ${fullName}`);
  return { owner, name };
}

async function fetchFileContents(options: {
  config: GitHubAppConfig;
  installationGithubId: number;
  owner: string;
  name: string;
  commitSha: string;
  paths: string[];
}): Promise<Map<string, string>> {
  const octokit = createInstallationOctokit(options.config, options.installationGithubId);
  const out = new Map<string, string>();
  for (const path of options.paths.slice(0, MAX_SCAN_FILES)) {
    try {
      const response = await octokit.rest.repos.getContent({
        owner: options.owner,
        repo: options.name,
        path,
        ref: options.commitSha,
      });
      const data = response.data;
      if (Array.isArray(data) || data.type !== "file" || !("content" in data) || !data.content) {
        continue;
      }
      const encoding = "encoding" in data && data.encoding === "base64" ? "base64" : "utf8";
      const buf = Buffer.from(String(data.content).replace(/\n/g, ""), encoding);
      out.set(path, buf.toString("utf8").slice(0, MAX_FILE_SNIPPET_CHARS));
    } catch {
      // Missing or binary files are skipped.
    }
  }
  return out;
}

async function fetchPullPatches(options: {
  config: GitHubAppConfig;
  installationGithubId: number;
  owner: string;
  name: string;
  pullNumber: number;
}): Promise<Map<string, string>> {
  const octokit = createInstallationOctokit(options.config, options.installationGithubId);
  const files = await octokit.paginate(octokit.rest.pulls.listFiles, {
    owner: options.owner,
    repo: options.name,
    pull_number: options.pullNumber,
    per_page: 100,
  });
  const out = new Map<string, string>();
  for (const file of files.slice(0, MAX_SCAN_FILES)) {
    if (file.patch) out.set(file.filename, file.patch.slice(0, MAX_FILE_SNIPPET_CHARS));
  }
  return out;
}

export async function runCodeBugscanJob(options: BugScanJobContext) {
  const payload = codeBugscanPayloadSchema.parse(options.payload);
  const kek = options.kek ?? null;
  if (!kek) {
    throw new Error("GITZMO_KEK is required to decrypt org AI API keys");
  }
  if (!options.config) {
    throw new Error("GitHub App config is required for bug detection scans");
  }

  const prepared = await withOrgRls(options.db, payload.orgId, async (tx) => {
    const repos = await tx
      .select()
      .from(repo)
      .where(and(forOrg(repo, payload.orgId), eq(repo.id, payload.repoId)))
      .limit(1);
    const repoRow = repos[0];
    if (!repoRow) throw new Error("Repository not found");

    const settingsRows = await tx
      .select()
      .from(orgAiSettings)
      .where(forOrg(orgAiSettings, payload.orgId))
      .limit(1);
    const settings = settingsRows[0];
    if (!settings?.encryptedApiKey) {
      throw new Error("Organization AI key is not configured");
    }
    if (!isAiProviderId(settings.provider)) {
      throw new Error(`Unsupported AI provider: ${settings.provider}`);
    }

    const apiKey = decryptString(parseEncryptedBlob(settings.encryptedApiKey), kek);

    const snapshots = await tx
      .select()
      .from(codeSnapshot)
      .where(
        and(
          forOrg(codeSnapshot, payload.orgId),
          eq(codeSnapshot.repoId, payload.repoId),
          inArray(codeSnapshot.status, ["ready", "partial"]),
        ),
      )
      .orderBy(desc(codeSnapshot.indexedAt))
      .limit(24);
    const snapshot =
      snapshots.find((row) => row.status === "ready") ??
      snapshots.find((row) => row.status === "partial") ??
      null;

    let pullRow: typeof pullRequest.$inferSelect | null = null;
    let changedPaths: string[] = payload.paths ?? [];

    if (payload.scope === "pr") {
      if (!payload.pullNumber) throw new Error("pullNumber is required for PR scans");
      const pulls = await tx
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
      pullRow = pulls[0] ?? null;
      if (!pullRow) throw new Error("Pull request not found");

      const prFiles = await tx
        .select({ path: pullRequestFile.path })
        .from(pullRequestFile)
        .where(
          and(
            forOrg(pullRequestFile, payload.orgId),
            eq(pullRequestFile.pullRequestId, pullRow.id),
          ),
        );
      if (prFiles.length > 0) {
        changedPaths = prFiles.map((file) => file.path);
      }
    }

    const commitSha =
      payload.commitSha ?? pullRow?.headSha ?? snapshot?.commitSha ?? repoRow.defaultBranch;

    let fileMetrics: Array<{ path: string; language: string | null }> = [];
    let edges: BugScanPromptEdge[] = [];

    if (snapshot) {
      const metricQuery =
        changedPaths.length > 0
          ? and(
              forOrg(codeFileMetric, payload.orgId),
              eq(codeFileMetric.snapshotId, snapshot.id),
              inArray(codeFileMetric.path, changedPaths.slice(0, MAX_SCAN_FILES)),
            )
          : and(forOrg(codeFileMetric, payload.orgId), eq(codeFileMetric.snapshotId, snapshot.id));

      fileMetrics = await tx
        .select({
          path: codeFileMetric.path,
          language: codeFileMetric.language,
        })
        .from(codeFileMetric)
        .where(metricQuery)
        .limit(MAX_SCAN_FILES);

      const edgeRows = await tx
        .select({
          sourcePath: codeDependency.sourcePath,
          targetPath: codeDependency.targetPath,
        })
        .from(codeDependency)
        .where(
          and(forOrg(codeDependency, payload.orgId), eq(codeDependency.snapshotId, snapshot.id)),
        )
        .limit(500);

      const pathSet = new Set(
        (changedPaths.length > 0 ? changedPaths : fileMetrics.map((f) => f.path)).slice(
          0,
          MAX_SCAN_FILES,
        ),
      );
      edges = edgeRows
        .filter(
          (edge) =>
            edge.targetPath && (pathSet.has(edge.sourcePath) || pathSet.has(edge.targetPath)),
        )
        .map((edge) => ({
          sourcePath: edge.sourcePath,
          targetPath: edge.targetPath as string,
        }));
    }

    if (changedPaths.length === 0 && fileMetrics.length > 0) {
      changedPaths = fileMetrics.map((file) => file.path);
    }

    const installations = await tx
      .select()
      .from(githubInstallation)
      .where(forOrg(githubInstallation, payload.orgId))
      .limit(1);
    const installation = installations[0];
    if (!installation) throw new Error("GitHub installation not found");

    return {
      repoRow,
      pullRow,
      commitSha,
      changedPaths: changedPaths.slice(0, MAX_SCAN_FILES),
      fileMetrics,
      edges,
      installationGithubId: Number(installation.installationId),
      credentials: {
        provider: settings.provider as AiProviderId,
        model: settings.model,
        apiKey,
        baseUrl: settings.baseUrl,
      },
    };
  });

  const { owner, name } = splitFullName(prepared.repoRow.fullName);
  const contents = await fetchFileContents({
    config: options.config,
    installationGithubId: prepared.installationGithubId,
    owner,
    name,
    commitSha: prepared.commitSha,
    paths: prepared.changedPaths,
  });

  let patches = new Map<string, string>();
  if (payload.scope === "pr" && payload.pullNumber) {
    patches = await fetchPullPatches({
      config: options.config,
      installationGithubId: prepared.installationGithubId,
      owner,
      name,
      pullNumber: payload.pullNumber,
    });
  }

  const languageByPath = new Map(prepared.fileMetrics.map((file) => [file.path, file.language]));
  const files: BugScanPromptFile[] = prepared.changedPaths.map((path) => ({
    path,
    language: languageByPath.get(path) ?? null,
    content: contents.get(path) ?? null,
    patch: patches.get(path) ?? null,
  }));

  const detection = await detectBugsWithAi({
    credentials: prepared.credentials,
    scope: payload.scope,
    repoFullName: prepared.repoRow.fullName,
    commitSha: prepared.commitSha,
    pullNumber: payload.pullNumber,
    paths: payload.paths,
    files,
    edges: prepared.edges,
  });

  const gated = gateBugFindings(detection.findings);
  const inserted = await insertAcceptedFindings(options.db, {
    orgId: payload.orgId,
    repoId: payload.repoId,
    pullRequestId: prepared.pullRow?.id ?? null,
    commitSha: prepared.commitSha,
    branch: prepared.pullRow?.headRef ?? prepared.repoRow.defaultBranch,
    findings: gated.accepted.map((finding) => ({
      ...finding,
      status: "open" as const,
    })),
  });

  const scannedAt = new Date();
  await withOrgRls(options.db, payload.orgId, async (tx) => {
    await tx
      .update(repo)
      .set({ lastBugScanAt: scannedAt, updatedAt: scannedAt })
      .where(and(forOrg(repo, payload.orgId), eq(repo.id, payload.repoId)));
  });

  return {
    inserted: inserted.length,
    rejected: gated.rejected.length + detection.rejected.length,
    notes: detection.notes,
    inputTokens: detection.inputTokens,
    outputTokens: detection.outputTokens,
    bugIds: inserted.map((row) => row.id),
    lastBugScanAt: scannedAt.toISOString(),
  };
}

export async function handleCodeBugscanJob(
  name: string,
  ctx: BugScanJobContext,
): Promise<Awaited<ReturnType<typeof runCodeBugscanJob>>> {
  if (name !== "code.bugscan") {
    throw new Error(`Unsupported bug detection job: ${name}`);
  }
  return runCodeBugscanJob(ctx);
}
