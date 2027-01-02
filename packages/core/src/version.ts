/** Build-time identity for a running Gitzmo instance. */

export type InstanceVersion = {
  /** Semantic or package version string (e.g. 0.1.0). */
  version: string;
  /** Full or short git SHA baked at image/build time. */
  gitSha: string;
  /** Short SHA for display (7 chars when possible). */
  gitShaShort: string;
  /** ISO build timestamp when available. */
  buildTime: string | null;
  /** Upstream GitHub repo used for update checks (owner/name). */
  githubRepo: string;
  /** Branch tracked for updates (usually main). */
  githubRef: string;
};

const DEFAULT_VERSION = "0.0.0";
const DEFAULT_SHA = "unknown";
const DEFAULT_REPO = "Gitzmohq/gitzmo";
const DEFAULT_REF = "main";

function readEnv(source: NodeJS.ProcessEnv, key: string): string | undefined {
  const value = source[key];
  if (value === undefined || value === "") return undefined;
  return value;
}

function shortSha(sha: string): string {
  if (sha === DEFAULT_SHA) return sha;
  return sha.length > 7 ? sha.slice(0, 7) : sha;
}

/** Read version/commit metadata from process env (baked via Docker build args). */
export function getInstanceVersion(source: NodeJS.ProcessEnv = process.env): InstanceVersion {
  const version = readEnv(source, "GITZMO_VERSION") ?? DEFAULT_VERSION;
  const gitSha = readEnv(source, "GITZMO_GIT_SHA") ?? DEFAULT_SHA;
  const buildTime = readEnv(source, "GITZMO_BUILD_TIME") ?? null;
  const githubRepo = readEnv(source, "GITZMO_GITHUB_REPO") ?? DEFAULT_REPO;
  const githubRef = readEnv(source, "GITZMO_GITHUB_REF") ?? DEFAULT_REF;

  return {
    version,
    gitSha,
    gitShaShort: shortSha(gitSha),
    buildTime,
    githubRepo,
    githubRef,
  };
}

export function githubCommitUrl(repo: string, sha: string): string {
  return `https://github.com/${repo}/commit/${sha}`;
}

export function githubCompareUrl(repo: string, base: string, head: string): string {
  return `https://github.com/${repo}/compare/${base}...${head}`;
}

export function githubReleaseUrl(repo: string, tag: string): string {
  return `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}`;
}
