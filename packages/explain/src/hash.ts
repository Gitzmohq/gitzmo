import { createHash } from "node:crypto";
import type { ExplainScopeType } from "./constants";

export type ExplainContentFile = {
  path: string;
  /** Redacted source snippet (may be empty for structure-only hashing). */
  content?: string;
  language?: string | null;
  loc?: number | null;
  fanIn?: number | null;
  fanOut?: number | null;
};

export type ExplainContentEdge = {
  sourcePath: string;
  targetPath: string;
};

export type ExplainContentInput = {
  scopeType: ExplainScopeType;
  scopePath: string;
  commitSha: string;
  files: ExplainContentFile[];
  edges: ExplainContentEdge[];
};

/**
 * Deterministic content hash for cache keys.
 * Stable across object key order and file insertion order.
 */
export function hashExplainContent(input: ExplainContentInput): string {
  const files = [...input.files]
    .map((file) => ({
      path: file.path,
      content: file.content ?? "",
      language: file.language ?? "",
      loc: file.loc ?? 0,
      fanIn: file.fanIn ?? 0,
      fanOut: file.fanOut ?? 0,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));

  const edges = [...input.edges]
    .map((edge) => ({
      sourcePath: edge.sourcePath,
      targetPath: edge.targetPath,
    }))
    .sort((a, b) => {
      const left = `${a.sourcePath}\0${a.targetPath}`;
      const right = `${b.sourcePath}\0${b.targetPath}`;
      return left.localeCompare(right);
    });

  const payload = JSON.stringify({
    scopeType: input.scopeType,
    scopePath: input.scopePath,
    commitSha: input.commitSha,
    files,
    edges,
  });

  return createHash("sha256").update(payload).digest("hex");
}

export function cacheKeyParts(options: {
  orgId: string;
  repoId: string;
  scopeType: ExplainScopeType;
  scopePath: string;
  contentHash: string;
  modelId: string;
  promptVersion: string;
}) {
  return {
    orgId: options.orgId,
    repoId: options.repoId,
    scopeType: options.scopeType,
    scopePath: options.scopePath,
    contentHash: options.contentHash,
    modelId: options.modelId,
    promptVersion: options.promptVersion,
  };
}
