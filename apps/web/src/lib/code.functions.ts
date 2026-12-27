import {
  canConfigureRepos,
  canViewRepos,
  principalFromMembership,
  requireOrgPermission,
} from "@gitzmo/auth";
import { forOrg, withOrgRls } from "@gitzmo/db";
import {
  codeDependency,
  codeFileMetric,
  codeSnapshot,
  pullRequest,
  pullRequestImpact,
  repo,
} from "@gitzmo/db/schema";
import { enqueueJobDeduped } from "@gitzmo/jobs";
import { buildArchitectureMermaid } from "@gitzmo/map";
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

export const getRepoCodeMap = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: "check",
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "repo", action: "view" },
      data.orgId,
    );

    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const repos = await tx
        .select()
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
        .limit(1);
      const repoRow = repos[0];
      if (!repoRow) throw new Error("Repository not found");

      const snapshots = await tx
        .select()
        .from(codeSnapshot)
        .where(
          and(
            forOrg(codeSnapshot, data.orgId),
            eq(codeSnapshot.repoId, data.repoId),
            eq(codeSnapshot.status, "ready"),
          ),
        )
        .orderBy(desc(codeSnapshot.indexedAt))
        .limit(1);
      const snapshot = snapshots[0] ?? null;
      if (!snapshot) {
        return {
          repo: {
            id: repoRow.id,
            fullName: repoRow.fullName,
            defaultBranch: repoRow.defaultBranch,
          },
          snapshot: null,
          files: [],
          edges: [],
          architectureMermaid: 'flowchart TB\n  empty["No index yet"]\n',
          canReindex: canConfigureRepos(membership.role),
        };
      }

      const [files, edges] = await Promise.all([
        tx
          .select({
            path: codeFileMetric.path,
            directory: codeFileMetric.directory,
            language: codeFileMetric.language,
            loc: codeFileMetric.loc,
            functionCount: codeFileMetric.functionCount,
            cyclomaticComplexity: codeFileMetric.cyclomaticComplexity,
            commits30d: codeFileMetric.commits30d,
            commits90d: codeFileMetric.commits90d,
            commits365d: codeFileMetric.commits365d,
            authorCount: codeFileMetric.authorCount,
            topAuthorsJson: codeFileMetric.topAuthorsJson,
            fanIn: codeFileMetric.fanIn,
            fanOut: codeFileMetric.fanOut,
            instability: codeFileMetric.instability,
            cycleId: codeFileMetric.cycleId,
            clusterId: codeFileMetric.clusterId,
          })
          .from(codeFileMetric)
          .where(
            and(forOrg(codeFileMetric, data.orgId), eq(codeFileMetric.snapshotId, snapshot.id)),
          )
          .limit(5000),
        tx
          .select({
            sourcePath: codeDependency.sourcePath,
            targetPath: codeDependency.targetPath,
            typeOnly: codeDependency.typeOnly,
          })
          .from(codeDependency)
          .where(
            and(
              forOrg(codeDependency, data.orgId),
              eq(codeDependency.snapshotId, snapshot.id),
              eq(codeDependency.resolution, "resolved"),
            ),
          )
          .limit(20000),
      ]);

      const resolvedEdges = edges
        .filter((edge) => edge.targetPath)
        .map((edge) => ({
          sourcePath: edge.sourcePath,
          targetPath: edge.targetPath as string,
          typeOnly: Boolean(edge.typeOnly),
        }));

      const serializableFiles = files.map((file) => ({
        path: file.path,
        directory: file.directory,
        language: file.language,
        loc: file.loc,
        functionCount: file.functionCount,
        cyclomaticComplexity: file.cyclomaticComplexity,
        commits30d: file.commits30d,
        commits90d: file.commits90d,
        commits365d: file.commits365d,
        authorCount: file.authorCount,
        topAuthorsJson: Array.isArray(file.topAuthorsJson)
          ? (file.topAuthorsJson as Array<
              string | { login?: string; name?: string; commits?: number }
            >)
          : [],
        fanIn: file.fanIn,
        fanOut: file.fanOut,
        instability: file.instability,
        cycleId: file.cycleId,
        clusterId: file.clusterId,
      }));

      return {
        repo: { id: repoRow.id, fullName: repoRow.fullName, defaultBranch: repoRow.defaultBranch },
        snapshot: {
          id: snapshot.id,
          commitSha: snapshot.commitSha,
          status: snapshot.status,
          healthGrade: snapshot.healthGrade,
          healthScore: snapshot.healthScore,
          cycleCount: snapshot.cycleCount,
          fileCount: snapshot.fileCount,
          dependencyCount: snapshot.dependencyCount,
          indexedAt: snapshot.indexedAt?.toISOString() ?? null,
        },
        files: serializableFiles,
        edges: resolvedEdges,
        architectureMermaid: buildArchitectureMermaid({ edges: resolvedEdges }),
        canReindex: canConfigureRepos(membership.role),
      };
    });
  });

export const getRepoCodeCity = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: "check",
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "repo", action: "view" },
      data.orgId,
    );

    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const repos = await tx
        .select()
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
        .limit(1);
      const repoRow = repos[0];
      if (!repoRow) throw new Error("Repository not found");

      const snapshots = await tx
        .select()
        .from(codeSnapshot)
        .where(
          and(
            forOrg(codeSnapshot, data.orgId),
            eq(codeSnapshot.repoId, data.repoId),
            eq(codeSnapshot.status, "ready"),
          ),
        )
        .orderBy(desc(codeSnapshot.indexedAt))
        .limit(24);

      const ordered = [...snapshots].reverse();
      const filesBySnapshot: Record<
        string,
        Array<{
          path: string;
          directory: string;
          language: string | null;
          loc: number | null;
          cyclomaticComplexity: number | null;
          commits90d: number;
          authorCount: number;
          fanIn: number;
          fanOut: number;
          cycleId: number | null;
        }>
      > = {};

      for (const snapshot of ordered) {
        const files = await tx
          .select({
            path: codeFileMetric.path,
            directory: codeFileMetric.directory,
            language: codeFileMetric.language,
            loc: codeFileMetric.loc,
            cyclomaticComplexity: codeFileMetric.cyclomaticComplexity,
            commits90d: codeFileMetric.commits90d,
            authorCount: codeFileMetric.authorCount,
            fanIn: codeFileMetric.fanIn,
            fanOut: codeFileMetric.fanOut,
            cycleId: codeFileMetric.cycleId,
          })
          .from(codeFileMetric)
          .where(
            and(forOrg(codeFileMetric, data.orgId), eq(codeFileMetric.snapshotId, snapshot.id)),
          )
          .limit(5000);
        filesBySnapshot[snapshot.id] = files;
      }

      return {
        repo: { id: repoRow.id, fullName: repoRow.fullName, defaultBranch: repoRow.defaultBranch },
        snapshots: ordered.map((snapshot) => ({
          id: snapshot.id,
          commitSha: snapshot.commitSha,
          indexedAt: snapshot.indexedAt?.toISOString() ?? null,
          fileCount: snapshot.fileCount,
          dependencyCount: snapshot.dependencyCount,
          cycleCount: snapshot.cycleCount,
          healthGrade: snapshot.healthGrade,
        })),
        filesBySnapshot,
        canReindex: canConfigureRepos(membership.role),
      };
    });
  });

export const triggerCodeReindex = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; repoId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canConfigureRepos(membership.role)) throw new Error("Forbidden");
    const db = getDb();
    await enqueueJobDeduped(db, {
      name: "code.index",
      orgId: data.orgId,
      payload: {
        orgId: data.orgId,
        repoId: data.repoId,
        trigger: "manual",
      },
    });
    return { ok: true as const };
  });

export const getPullRequestImpact = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string; pullNumber: number }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");

    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const prs = await tx
        .select()
        .from(pullRequest)
        .where(
          and(
            forOrg(pullRequest, data.orgId),
            eq(pullRequest.repoId, data.repoId),
            eq(pullRequest.number, data.pullNumber),
          ),
        )
        .limit(1);
      const pr = prs[0];
      if (!pr) return { impact: null };

      const impacts = await tx
        .select()
        .from(pullRequestImpact)
        .where(
          and(
            forOrg(pullRequestImpact, data.orgId),
            eq(pullRequestImpact.pullRequestId, pr.id),
            eq(pullRequestImpact.headSha, pr.headSha ?? ""),
          ),
        )
        .orderBy(desc(pullRequestImpact.updatedAt))
        .limit(1);

      const impact = impacts[0] ?? null;
      if (!impact) return { impact: null };

      return {
        impact: {
          id: impact.id,
          status: impact.status,
          riskLevel: impact.riskLevel,
          headSha: impact.headSha,
          baseSha: impact.baseSha,
          summaryJson: (impact.summaryJson ?? null) as
            | { summary?: string; text?: string }
            | string
            | null,
          affectedFilesJson: (impact.affectedFilesJson ?? null) as {
            hop1?: string[];
            hop2?: string[];
          } | null,
          newCyclesJson: (impact.newCyclesJson ?? null) as string[][] | null,
          affectedTestsJson: (impact.affectedTestsJson ?? null) as string[] | null,
          suggestedReviewersJson: (impact.suggestedReviewersJson ?? null) as Array<{
            login: string;
            reason?: string;
            score?: number;
          }> | null,
          error: impact.error,
          computedAt: impact.computedAt?.toISOString() ?? null,
        },
      };
    });
  });
