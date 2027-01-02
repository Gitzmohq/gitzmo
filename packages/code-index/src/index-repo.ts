import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { filterIgnoredFiles } from "@gitzmo/ai";
import { createId } from "@gitzmo/core";
import type { KeyEncryptionKey } from "@gitzmo/crypto";
import { andForOrg, type Database, withOrgRls } from "@gitzmo/db";
import {
  codeBlobAnalysis,
  codeCoupling,
  codeDependency,
  codeFileMetric,
  codeSnapshot,
  githubInstallation,
  repo,
} from "@gitzmo/db/schema";
import type { GitHubAppConfig } from "@gitzmo/github";
import { getInstallationToken, withRateLimitRetry } from "@gitzmo/github";
import { createConsoleLogger, redactSensitiveString } from "@gitzmo/observability";
import { Octokit } from "@octokit/rest";
import { eq, inArray } from "drizzle-orm";
import { INDEX_IGNORE_PATHS, MAX_FILE_BYTES, MAX_FILES, PARSER_VERSION } from "./constants";
import {
  batchCheckBlobSizes,
  buildTreeFromGithubApi,
  cleanupWorkspace,
  cloneBareBlobless,
  fetchBlobBatch,
  fetchBlobFromGithub,
  gitExec,
  githubCloneUrl,
  listTreeBlobs,
  prefetchBlobs,
  resolveHeadSha,
} from "./git/clone";
import { computeHistoryMetrics, historyLogArgs, parseRawLog } from "./git/history";
import { computeHealthGrade } from "./graph/health";
import {
  assignLouvainClusters,
  buildCycleIdMap,
  buildGraph,
  computeFanMetrics,
  edgesToGraphInput,
  findCyclesTarjan,
} from "./graph/metrics";
import { parseSource, resolveImports } from "./parse";
import { detectLanguage } from "./parse/detect";
import type { FileAnalysis } from "./parse/types";

const HOTSPOT_MIN_COMMITS_90 = 5;
const HOTSPOT_MIN_COMPLEXITY = 15;
const COUPLING_MIN_SUPPORT = 3;
const INSERT_CHUNK = 200;

const log = createConsoleLogger("code-index");

export type IndexRepositoryOptions = {
  db: Database;
  orgId: string;
  repoId: string;
  commitSha?: string;
  /** When true, redo indexing even if a snapshot already exists for the commit. */
  force?: boolean;
  config?: GitHubAppConfig | null;
  kek?: KeyEncryptionKey | null;
  workDir?: string;
};

function directoryOf(filePath: string): string {
  const idx = filePath.lastIndexOf("/");
  return idx >= 0 ? filePath.slice(0, idx) : "";
}

function isHotspot(commits90d: number, complexity: number): boolean {
  return commits90d >= HOTSPOT_MIN_COMMITS_90 && complexity >= HOTSPOT_MIN_COMPLEXITY;
}

async function loadRepoContext(db: Database, orgId: string, repoId: string) {
  return withOrgRls(db, orgId, async (tx) => {
    const rows = await tx
      .select()
      .from(repo)
      .where(andForOrg(repo, orgId, eq(repo.id, repoId)))
      .limit(1);
    const repoRow = rows[0];
    if (!repoRow) throw new Error("Repo not found for org");
    if (!repoRow.installationId) throw new Error("Repo is missing installation link");

    const installations = await tx
      .select()
      .from(githubInstallation)
      .where(eq(githubInstallation.id, repoRow.installationId))
      .limit(1);
    const installation = installations[0];
    if (!installation) throw new Error("Installation not found");

    return { repoRow, installation };
  });
}

async function upsertSnapshotRunning(
  db: Database,
  orgId: string,
  repoId: string,
  commitSha: string,
  force = false,
): Promise<string> {
  return withOrgRls(db, orgId, async (tx) => {
    const existing = await tx
      .select()
      .from(codeSnapshot)
      .where(
        andForOrg(
          codeSnapshot,
          orgId,
          eq(codeSnapshot.repoId, repoId),
          eq(codeSnapshot.commitSha, commitSha),
          eq(codeSnapshot.parserVersion, PARSER_VERSION),
        ),
      )
      .limit(1);

    if (existing[0]) {
      // "running" means a previous attempt was interrupted (worker crash / kill).
      const shouldForceRedo =
        force ||
        existing[0].status === "partial" ||
        existing[0].status === "error" ||
        existing[0].status === "running";
      if (shouldForceRedo) {
        await tx.delete(codeFileMetric).where(eq(codeFileMetric.snapshotId, existing[0].id));
        await tx.delete(codeDependency).where(eq(codeDependency.snapshotId, existing[0].id));
        await tx.delete(codeCoupling).where(eq(codeCoupling.snapshotId, existing[0].id));
      }
      await tx
        .update(codeSnapshot)
        .set({
          status: "running",
          error: null,
          fileCount: 0,
          dependencyCount: 0,
          cycleCount: 0,
          skippedFileCount: 0,
          healthGrade: null,
          healthScore: null,
          healthComponentsJson: null,
          indexedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(codeSnapshot.id, existing[0].id));
      return existing[0].id;
    }

    const id = createId("csnap");
    await tx.insert(codeSnapshot).values({
      id,
      orgId,
      repoId,
      commitSha,
      kind: "default",
      parserVersion: PARSER_VERSION,
      status: "running",
    });
    return id;
  });
}

async function loadBlobCache(
  db: Database,
  orgId: string,
  repoId: string,
  blobShas: string[],
): Promise<Map<string, FileAnalysis>> {
  const cache = new Map<string, FileAnalysis>();
  if (blobShas.length === 0) return cache;

  return withOrgRls(db, orgId, async (tx) => {
    for (let i = 0; i < blobShas.length; i += INSERT_CHUNK) {
      const chunk = blobShas.slice(i, i + INSERT_CHUNK);
      const rows = await tx
        .select()
        .from(codeBlobAnalysis)
        .where(
          andForOrg(
            codeBlobAnalysis,
            orgId,
            eq(codeBlobAnalysis.repoId, repoId),
            eq(codeBlobAnalysis.parserVersion, PARSER_VERSION),
            inArray(codeBlobAnalysis.blobSha, chunk),
          ),
        );
      for (const row of rows) {
        cache.set(row.blobSha, {
          language: row.language ?? "unknown",
          imports: row.importsJson as FileAnalysis["imports"],
          exports: row.exportsJson as string[],
          loc: row.loc ?? 0,
          functionCount: row.functionCount ?? 0,
          cyclomaticComplexity: row.cyclomaticComplexity ?? 1,
        });
      }
    }
    return cache;
  });
}

export async function indexRepository(options: IndexRepositoryOptions) {
  const { db, orgId, repoId } = options;
  if (!options.config) throw new Error("GitHub App config is required for code indexing");

  const { repoRow, installation } = await loadRepoContext(db, orgId, repoId);
  const [owner, name] = repoRow.fullName.split("/");
  if (!owner || !name) throw new Error(`Invalid full_name ${repoRow.fullName}`);

  const tokenResult = await getInstallationToken({
    config: options.config,
    installationId: installation.installationId,
    cached: {
      encryptedToken: installation.encryptedToken,
      tokenExpiresAt: installation.tokenExpiresAt,
      tokenKekId: installation.tokenKekId,
    },
    kek: options.kek,
  });

  if (tokenResult.encrypted) {
    await withOrgRls(db, orgId, async (tx) => {
      await tx
        .update(githubInstallation)
        .set({
          encryptedToken: tokenResult.encrypted!.blob,
          tokenExpiresAt: tokenResult.encrypted!.expiresAt,
          tokenKekId: tokenResult.encrypted!.kekId,
          updatedAt: new Date(),
        })
        .where(eq(githubInstallation.id, installation.id));
    });
  }

  const workDir = options.workDir ?? join(tmpdir(), `gitzmo-code-index-${repoId}-${Date.now()}`);
  await mkdir(workDir, { recursive: true });

  let snapshotId: string | null = null;
  let usedGithubFallback = false;

  try {
    const cloneUrl = githubCloneUrl(owner, name);
    let gitDir: string;
    let commitSha: string;
    let blobs: Array<{ path: string; sha: string; size?: number }>;

    try {
      const cloned = await cloneBareBlobless({
        cloneUrl,
        branch: repoRow.defaultBranch,
        token: tokenResult.token,
        workDir,
      });
      gitDir = cloned.gitDir;
      if (options.commitSha) {
        commitSha = options.commitSha;
      } else {
        commitSha = await resolveHeadSha(gitDir, undefined, tokenResult.token);
      }
      const treeBlobs = await listTreeBlobs(gitDir, commitSha, tokenResult.token);
      blobs = treeBlobs.map((b) => ({ path: b.path, sha: b.sha, size: b.size }));
    } catch (cloneError) {
      usedGithubFallback = true;
      const cloneMessage = cloneError instanceof Error ? cloneError.message : String(cloneError);
      log.warn("git clone failed; falling back to GitHub API (no history)", {
        repoId,
        orgId,
        error: redactSensitiveString(cloneMessage),
      });
      gitDir = workDir;
      const octokit = new Octokit({ auth: tokenResult.token });
      const ref = await withRateLimitRetry(() =>
        octokit.rest.git.getRef({
          owner,
          repo: name,
          ref: `heads/${repoRow.defaultBranch}`,
        }),
      );
      commitSha = options.commitSha ?? ref.data.object.sha;
      const treeBlobs = await buildTreeFromGithubApi(octokit, owner, name, commitSha);
      blobs = treeBlobs.map((b) => ({ path: b.path, sha: b.sha, size: b.size }));
    }

    snapshotId = await upsertSnapshotRunning(db, orgId, repoId, commitSha, Boolean(options.force));

    const languageFiles = filterIgnoredFiles(
      blobs.map((b) => ({ path: b.path, sha: b.sha, size: b.size })),
      INDEX_IGNORE_PATHS,
    ).filter((f) => detectLanguage(f.path) !== null);

    // GitHub tree API includes sizes. A blobless clone does not, until after prefetch.
    const sizedLanguageFiles = usedGithubFallback
      ? languageFiles.filter((f) => f.size == null || f.size <= MAX_FILE_BYTES)
      : languageFiles;
    const apiOversizedSkipped = usedGithubFallback
      ? languageFiles.length - sizedLanguageFiles.length
      : 0;

    const capped = sizedLanguageFiles.slice(0, MAX_FILES);
    let skippedFileCount = sizedLanguageFiles.length - capped.length + apiOversizedSkipped;

    const fileAnalyses = new Map<string, FileAnalysis & { blobSha: string }>();
    const pathsSet = new Set(capped.map((f) => f.path));

    const blobShas = capped.map((f) => f.sha);
    const cache = await loadBlobCache(db, orgId, repoId, blobShas);

    // Only fetch blobs we still need to parse; cached analyses skip content I/O.
    const shasNeedingContent = [
      ...new Set(capped.filter((f) => !cache.has(f.sha)).map((f) => f.sha)),
    ];

    let blobContents: Map<string, Buffer>;
    const oversizedShas = new Set<string>();
    if (!usedGithubFallback) {
      if (shasNeedingContent.length > 0) {
        const prefetch = await prefetchBlobs(gitDir, shasNeedingContent, tokenResult.token);
        log.info("prefetched index blobs", {
          repoId,
          unique: prefetch.unique,
        });
      }
      const sizes = await batchCheckBlobSizes(gitDir, shasNeedingContent, tokenResult.token);
      const readableShas: string[] = [];
      for (const sha of shasNeedingContent) {
        const size = sizes.get(sha);
        if (size == null) continue;
        if (size > MAX_FILE_BYTES) {
          oversizedShas.add(sha);
          continue;
        }
        readableShas.push(sha);
      }
      skippedFileCount += capped.filter((f) => oversizedShas.has(f.sha)).length;
      blobContents = await fetchBlobBatch(gitDir, readableShas, tokenResult.token);
    } else {
      blobContents = new Map();
      const octokit = new Octokit({ auth: tokenResult.token });
      for (const sha of shasNeedingContent) {
        blobContents.set(sha, await fetchBlobFromGithub(octokit, owner, name, sha));
      }
    }

    const newCacheRows: Array<typeof codeBlobAnalysis.$inferInsert> = [];

    for (const file of capped) {
      if (oversizedShas.has(file.sha)) continue;

      let analysis = cache.get(file.sha);
      if (analysis) {
        fileAnalyses.set(file.path, { ...analysis, blobSha: file.sha });
        continue;
      }

      const contentBuf = blobContents.get(file.sha);
      if (!contentBuf) {
        log.warn("missing blob after prefetch; skipping file", {
          path: file.path,
          blobSha: file.sha,
        });
        continue;
      }
      if (contentBuf.length > MAX_FILE_BYTES) continue;

      const text = contentBuf.toString("utf8");
      const parsed = parseSource(file.path, text);
      if (!parsed) continue;
      analysis = parsed;
      newCacheRows.push({
        id: createId("cblob"),
        orgId,
        repoId,
        blobSha: file.sha,
        language: parsed.language,
        parserVersion: PARSER_VERSION,
        importsJson: parsed.imports,
        exportsJson: parsed.exports,
        loc: parsed.loc,
        functionCount: parsed.functionCount,
        cyclomaticComplexity: parsed.cyclomaticComplexity,
      });
      fileAnalyses.set(file.path, { ...analysis, blobSha: file.sha });
    }

    if (newCacheRows.length > 0) {
      await withOrgRls(db, orgId, async (tx) => {
        for (let i = 0; i < newCacheRows.length; i += INSERT_CHUNK) {
          await tx
            .insert(codeBlobAnalysis)
            .values(newCacheRows.slice(i, i + INSERT_CHUNK))
            .onConflictDoNothing();
        }
      });
    }

    const analysisOnly = new Map<string, FileAnalysis>();
    for (const [path, row] of fileAnalyses) {
      analysisOnly.set(path, row);
    }

    const dependencyEdges = resolveImports(analysisOnly, pathsSet);
    const runtimeGraphEdges = edgesToGraphInput(dependencyEdges, false);
    const fanGraphEdges = edgesToGraphInput(dependencyEdges, true);

    const runtimeGraph = buildGraph(runtimeGraphEdges, { includeTypeOnly: false });
    const fanGraph = buildGraph(fanGraphEdges, { includeTypeOnly: true });
    const fanMetrics = computeFanMetrics(fanGraph);
    const cycleGroups = findCyclesTarjan(runtimeGraph);
    const cycleIdMap = buildCycleIdMap(cycleGroups);
    const clusterMap = assignLouvainClusters(fanGraph);

    let historyMetrics = computeHistoryMetrics([]);
    let historyIncomplete = false;
    if (!usedGithubFallback) {
      try {
        const { stdout } = await gitExec(gitDir, historyLogArgs(commitSha), tokenResult.token);
        historyMetrics = computeHistoryMetrics(parseRawLog(stdout));
      } catch (historyError) {
        historyIncomplete = true;
        const historyMessage =
          historyError instanceof Error ? historyError.message : String(historyError);
        log.warn("git history failed; continuing without history metrics", {
          repoId,
          orgId,
          error: redactSensitiveString(historyMessage),
        });
      }
    }

    const unresolvedCount = dependencyEdges.filter((e) => e.resolution === "unresolved").length;
    const unresolvedRatio =
      dependencyEdges.length === 0 ? 0 : unresolvedCount / dependencyEdges.length;

    let totalInstability = 0;
    let instabilityCount = 0;
    const hotspots: string[] = [];

    for (const [path, analysis] of fileAnalyses) {
      const fan = fanMetrics.get(path);
      if (fan) {
        totalInstability += fan.instability;
        instabilityCount += 1;
      }
      const churn = historyMetrics.churnByPath.get(path);
      const commits90d = churn?.commits90d ?? 0;
      if (isHotspot(commits90d, analysis.cyclomaticComplexity)) {
        hotspots.push(path);
      }
    }

    const avgInstability = instabilityCount === 0 ? 0 : totalInstability / instabilityCount;
    const health = computeHealthGrade({
      cycleCount: cycleGroups.length,
      avgInstability,
      hotspotCount: hotspots.length,
      unresolvedRatio,
    });

    const status =
      skippedFileCount > 0 || usedGithubFallback || historyIncomplete
        ? ("partial" as const)
        : ("ready" as const);

    await withOrgRls(db, orgId, async (tx) => {
      await tx
        .delete(codeFileMetric)
        .where(andForOrg(codeFileMetric, orgId, eq(codeFileMetric.snapshotId, snapshotId!)));
      await tx
        .delete(codeDependency)
        .where(andForOrg(codeDependency, orgId, eq(codeDependency.snapshotId, snapshotId!)));
      await tx
        .delete(codeCoupling)
        .where(andForOrg(codeCoupling, orgId, eq(codeCoupling.snapshotId, snapshotId!)));

      const fileRows: Array<typeof codeFileMetric.$inferInsert> = [];
      for (const [path, analysis] of fileAnalyses) {
        const fan = fanMetrics.get(path);
        const churn = historyMetrics.churnByPath.get(path);
        fileRows.push({
          id: createId("cfile"),
          orgId,
          repoId,
          snapshotId: snapshotId!,
          path,
          directory: directoryOf(path),
          language: analysis.language,
          blobSha: analysis.blobSha,
          loc: analysis.loc,
          functionCount: analysis.functionCount,
          cyclomaticComplexity: analysis.cyclomaticComplexity,
          commits30d: churn?.commits30d ?? 0,
          commits90d: churn?.commits90d ?? 0,
          commits365d: churn?.commits365d ?? 0,
          authorCount: churn?.authorCount ?? 0,
          topAuthorsJson: churn?.topAuthors ?? [],
          fanIn: fan?.fanIn ?? 0,
          fanOut: fan?.fanOut ?? 0,
          instability: fan?.instability ?? 0,
          cycleId: cycleIdMap.get(path) ?? null,
          clusterId: clusterMap.get(path) ?? null,
        });
      }

      for (let i = 0; i < fileRows.length; i += INSERT_CHUNK) {
        await tx.insert(codeFileMetric).values(fileRows.slice(i, i + INSERT_CHUNK));
      }

      const depRows: Array<typeof codeDependency.$inferInsert> = dependencyEdges.map((edge) => ({
        id: createId("cdep"),
        orgId,
        repoId,
        snapshotId: snapshotId!,
        sourcePath: edge.sourcePath,
        targetPath: edge.targetPath ?? null,
        externalName: edge.externalName ?? null,
        kind: edge.kind,
        line: edge.line ?? null,
        typeOnly: edge.typeOnly ? 1 : 0,
        resolution: edge.resolution,
      }));

      for (let i = 0; i < depRows.length; i += INSERT_CHUNK) {
        await tx.insert(codeDependency).values(depRows.slice(i, i + INSERT_CHUNK));
      }

      const couplingRows: Array<typeof codeCoupling.$inferInsert> = [];
      for (const [key, supportCount] of historyMetrics.couplingPairs) {
        if (supportCount < COUPLING_MIN_SUPPORT) continue;
        const [pathA, pathB] = key.split("\0");
        if (!pathA || !pathB) continue;
        couplingRows.push({
          id: createId("ccpl"),
          orgId,
          repoId,
          snapshotId: snapshotId!,
          pathA,
          pathB,
          supportCount,
        });
      }
      for (let i = 0; i < couplingRows.length; i += INSERT_CHUNK) {
        await tx.insert(codeCoupling).values(couplingRows.slice(i, i + INSERT_CHUNK));
      }

      await tx
        .update(codeSnapshot)
        .set({
          status,
          fileCount: fileAnalyses.size,
          dependencyCount: dependencyEdges.length,
          cycleCount: cycleGroups.length,
          skippedFileCount,
          healthGrade: health.grade,
          healthScore: health.score,
          healthComponentsJson: JSON.stringify(health.components),
          indexedAt: new Date(),
          updatedAt: new Date(),
          error: null,
        })
        .where(eq(codeSnapshot.id, snapshotId!));
    });

    return {
      ok: true as const,
      snapshotId,
      commitSha,
      status,
      healthGrade: health.grade,
      healthScore: health.score,
      fileCount: fileAnalyses.size,
      cycleCount: cycleGroups.length,
      hotspots,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (snapshotId) {
      await withOrgRls(db, orgId, async (tx) => {
        await tx
          .update(codeSnapshot)
          .set({
            status: "error",
            error: message,
            updatedAt: new Date(),
          })
          .where(eq(codeSnapshot.id, snapshotId!));
      });
    }
    throw error;
  } finally {
    await cleanupWorkspace(workDir);
  }
}
