import { type AiProviderId, DEFAULT_IGNORE_PATHS, isAiProviderId } from "@gitzmo/ai";
import { createId } from "@gitzmo/core";
import { decryptString, type KeyEncryptionKey, parseEncryptedBlob } from "@gitzmo/crypto";
import { type Database, forOrg, withOrgRls } from "@gitzmo/db";
import {
  codeDependency,
  codeExplanation,
  codeFileMetric,
  codeSnapshot,
  githubInstallation,
  orgAiSettings,
  repo,
  repoReviewSettings,
} from "@gitzmo/db/schema";
import { createInstallationOctokit, type GitHubAppConfig, settingsFromRow } from "@gitzmo/github";
import { codeExplainPayloadSchema } from "@gitzmo/jobs";
import { buildArchitectureMermaid } from "@gitzmo/map";
import { and, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { assertWithinTokenBudget, readExplainDailyTokenLimit } from "./budget";
import { EXPLAIN_PROMPT_VERSION } from "./constants";
import { generateExplanation } from "./explain";
import { hashExplainContent } from "./hash";
import {
  attachRedactedSnippets,
  normalizeScopePath,
  selectEdgesForScope,
  selectFilesForScope,
} from "./scope";

export { type CodeExplainPayload, codeExplainPayloadSchema } from "@gitzmo/jobs";

export type ExplainJobContext = {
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

function startOfUtcDay(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

async function sumTokensUsedToday(
  tx: Parameters<Parameters<typeof withOrgRls>[2]>[0],
  orgId: string,
): Promise<number> {
  const since = startOfUtcDay();
  const rows = await tx
    .select({
      input: sql<number>`coalesce(sum(${codeExplanation.inputTokens}), 0)`,
      output: sql<number>`coalesce(sum(${codeExplanation.outputTokens}), 0)`,
    })
    .from(codeExplanation)
    .where(and(forOrg(codeExplanation, orgId), gte(codeExplanation.createdAt, since)));
  const row = rows[0];
  return Number(row?.input ?? 0) + Number(row?.output ?? 0);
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
  for (const path of options.paths.slice(0, 40)) {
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
      out.set(path, buf.toString("utf8"));
    } catch {
      // Missing or binary files are skipped; structure-only context still works.
    }
  }
  return out;
}

export async function runCodeExplainJob(options: ExplainJobContext) {
  const payload = codeExplainPayloadSchema.parse(options.payload);
  const scopePath = normalizeScopePath(payload.scopePath);
  const kek = options.kek ?? null;
  if (!kek) {
    throw new Error("GITZMO_KEK is required to decrypt org AI API keys");
  }

  return withOrgRls(options.db, payload.orgId, async (tx) => {
    const repos = await tx
      .select()
      .from(repo)
      .where(and(forOrg(repo, payload.orgId), eq(repo.id, payload.repoId)))
      .limit(1);
    const repoRow = repos[0];
    if (!repoRow) throw new Error("Repository not found");

    const snapshots = payload.snapshotId
      ? await tx
          .select()
          .from(codeSnapshot)
          .where(
            and(
              forOrg(codeSnapshot, payload.orgId),
              eq(codeSnapshot.id, payload.snapshotId),
              eq(codeSnapshot.repoId, payload.repoId),
            ),
          )
          .limit(1)
      : await tx
          .select()
          .from(codeSnapshot)
          .where(
            and(
              forOrg(codeSnapshot, payload.orgId),
              eq(codeSnapshot.repoId, payload.repoId),
              inArray(codeSnapshot.status, ["ready", "partial"]),
            ),
          )
          .orderBy(sql`${codeSnapshot.indexedAt} desc nulls last`)
          .limit(24);

    const snapshot =
      snapshots.find((row) => row.status === "ready") ??
      snapshots.find((row) => row.status === "partial") ??
      null;
    if (!snapshot || (snapshot.status !== "ready" && snapshot.status !== "partial")) {
      throw new Error("A code index snapshot is required before generating explanations.");
    }

    const aiRows = await tx
      .select()
      .from(orgAiSettings)
      .where(forOrg(orgAiSettings, payload.orgId))
      .limit(1);
    const aiRow = aiRows[0];
    if (!aiRow || !isAiProviderId(aiRow.provider)) {
      throw new Error("Configure an org AI provider key before generating explanations.");
    }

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
    const ignorePaths = settingsFromRow(settingRows[0] ?? null).ignorePaths.length
      ? settingsFromRow(settingRows[0] ?? null).ignorePaths
      : DEFAULT_IGNORE_PATHS;

    const [metricRows, dependencyRows] = await Promise.all([
      tx
        .select({
          path: codeFileMetric.path,
          directory: codeFileMetric.directory,
          language: codeFileMetric.language,
          loc: codeFileMetric.loc,
          fanIn: codeFileMetric.fanIn,
          fanOut: codeFileMetric.fanOut,
        })
        .from(codeFileMetric)
        .where(
          and(forOrg(codeFileMetric, payload.orgId), eq(codeFileMetric.snapshotId, snapshot.id)),
        ),
      tx
        .select({
          sourcePath: codeDependency.sourcePath,
          targetPath: codeDependency.targetPath,
        })
        .from(codeDependency)
        .where(
          and(forOrg(codeDependency, payload.orgId), eq(codeDependency.snapshotId, snapshot.id)),
        ),
    ]);

    const scopedFiles = selectFilesForScope(metricRows, payload.scopeType, scopePath, ignorePaths);
    const pathSet = new Set(scopedFiles.map((file) => file.path));
    const scopedEdges = selectEdgesForScope(
      dependencyRows
        .filter((edge): edge is { sourcePath: string; targetPath: string } =>
          Boolean(edge.targetPath),
        )
        .map((edge) => ({
          sourcePath: edge.sourcePath,
          targetPath: edge.targetPath as string,
        })),
      pathSet,
    );

    let contents = new Map<string, string>();
    if (options.config && repoRow.installationId && scopedFiles.length > 0) {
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
        contents = await fetchFileContents({
          config: options.config,
          installationGithubId: Number(installation.installationId),
          owner,
          name,
          commitSha: snapshot.commitSha,
          paths: scopedFiles.map((file) => file.path),
        });
      }
    }

    const filesWithSnippets = attachRedactedSnippets(scopedFiles, contents);
    const contentHash = hashExplainContent({
      scopeType: payload.scopeType,
      scopePath,
      commitSha: snapshot.commitSha,
      files: filesWithSnippets,
      edges: scopedEdges,
    });

    const modelId = aiRow.model;
    if (!payload.force) {
      const cached = await tx
        .select()
        .from(codeExplanation)
        .where(
          and(
            forOrg(codeExplanation, payload.orgId),
            eq(codeExplanation.repoId, payload.repoId),
            eq(codeExplanation.scopeType, payload.scopeType),
            eq(codeExplanation.scopePath, scopePath),
            eq(codeExplanation.contentHash, contentHash),
            eq(codeExplanation.modelId, modelId),
            eq(codeExplanation.promptVersion, EXPLAIN_PROMPT_VERSION),
            eq(codeExplanation.status, "ready"),
          ),
        )
        .limit(1);
      if (cached[0]) {
        return { ok: true as const, explanationId: cached[0].id, cached: true as const };
      }
    }

    const usedToday = await sumTokensUsedToday(tx, payload.orgId);
    assertWithinTokenBudget({
      usedToday,
      limit: readExplainDailyTokenLimit(),
    });

    const explanationId = payload.explanationId ?? createId("cex");
    const now = new Date();
    await tx
      .insert(codeExplanation)
      .values({
        id: explanationId,
        orgId: payload.orgId,
        repoId: payload.repoId,
        snapshotId: snapshot.id,
        scopeType: payload.scopeType,
        scopePath,
        contentHash,
        modelId,
        promptVersion: EXPLAIN_PROMPT_VERSION,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          codeExplanation.orgId,
          codeExplanation.repoId,
          codeExplanation.scopeType,
          codeExplanation.scopePath,
          codeExplanation.contentHash,
          codeExplanation.modelId,
          codeExplanation.promptVersion,
        ],
        set: {
          snapshotId: snapshot.id,
          status: "pending",
          error: null,
          updatedAt: now,
        },
      });

    const architectureMermaid =
      payload.scopeType === "architecture"
        ? buildArchitectureMermaid({
            edges: dependencyRows
              .filter((edge) => edge.targetPath)
              .map((edge) => ({
                sourcePath: edge.sourcePath,
                targetPath: edge.targetPath as string,
              })),
          })
        : undefined;

    try {
      const apiKey = decryptString(parseEncryptedBlob(aiRow.encryptedApiKey), kek);
      const generated = await generateExplanation({
        credentials: {
          provider: aiRow.provider as AiProviderId,
          model: aiRow.model,
          apiKey,
          baseUrl: aiRow.baseUrl,
        },
        scopeType: payload.scopeType,
        scopePath,
        repoFullName: repoRow.fullName,
        commitSha: snapshot.commitSha,
        files: filesWithSnippets,
        edges: scopedEdges,
        architectureMermaid,
      });

      // Re-check budget after the call using actual tokens.
      assertWithinTokenBudget({
        usedToday,
        estimatedAdditional: generated.inputTokens + generated.outputTokens,
        limit: readExplainDailyTokenLimit(),
      });

      await tx
        .update(codeExplanation)
        .set({
          summary: generated.summary,
          detailsJson: generated.details,
          mermaidDiagram: generated.mermaidDiagram,
          inputTokens: generated.inputTokens,
          outputTokens: generated.outputTokens,
          status: "ready",
          error: null,
          updatedAt: new Date(),
        })
        .where(and(forOrg(codeExplanation, payload.orgId), eq(codeExplanation.id, explanationId)));

      return { ok: true as const, explanationId, cached: false as const };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Explanation failed";
      await tx
        .update(codeExplanation)
        .set({
          status: "failed",
          error: message,
          updatedAt: new Date(),
        })
        .where(and(forOrg(codeExplanation, payload.orgId), eq(codeExplanation.id, explanationId)));
      throw error;
    }
  });
}

export async function handleCodeExplainJob(name: string, options: ExplainJobContext) {
  if (name === "code.explain") return runCodeExplainJob(options);
  throw new Error(`Unknown explain job: ${name}`);
}

export const handleExplainJob = handleCodeExplainJob;
