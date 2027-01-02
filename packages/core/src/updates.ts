import {
  getInstanceVersion,
  githubCommitUrl,
  githubCompareUrl,
  githubReleaseUrl,
  type InstanceVersion,
} from "./version";

export type UpdateCommitSummary = {
  sha: string;
  shaShort: string;
  title: string;
  url: string;
  authoredAt: string | null;
};

export type LatestReleaseSummary = {
  tag: string;
  name: string;
  url: string;
  publishedAt: string | null;
};

export type UpdateCheckResult = {
  checkedAt: string;
  behindBy: number;
  updateAvailable: boolean;
  latestSha: string | null;
  latestShaShort: string | null;
  compareUrl: string | null;
  commits: UpdateCommitSummary[];
  latestRelease: LatestReleaseSummary | null;
  error: string | null;
};

export type UpdateCheckOptions = {
  /** Force a network refresh even when cache is fresh. */
  force?: boolean;
  /** Override env for tests. */
  env?: NodeJS.ProcessEnv;
  /** Inject fetch for tests. */
  fetchImpl?: typeof fetch;
  /** Override now for tests. */
  now?: () => Date;
};

const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000;
const MAX_COMMITS = 12;
const USER_AGENT = "gitzmo-update-check";

type CacheEntry = {
  expiresAt: number;
  result: UpdateCheckResult;
};

let cache: CacheEntry | null = null;

function truthy(value: string | undefined): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

/** Update checks are on by default; set GITZMO_UPDATE_CHECK_ENABLED=0 to disable. */
export function isUpdateCheckEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.GITZMO_UPDATE_CHECK_ENABLED;
  if (raw === undefined || raw === "") return true;
  return truthy(raw);
}

export function getUpdateCheckIntervalMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.GITZMO_UPDATE_CHECK_INTERVAL_MS;
  if (!raw) return DEFAULT_INTERVAL_MS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 60_000) return DEFAULT_INTERVAL_MS;
  return parsed;
}

function emptyResult(
  checkedAt: string,
  error: string | null,
  version: InstanceVersion,
): UpdateCheckResult {
  return {
    checkedAt,
    behindBy: 0,
    updateAvailable: false,
    latestSha: null,
    latestShaShort: null,
    compareUrl:
      version.gitSha !== "unknown"
        ? githubCompareUrl(version.githubRepo, version.gitSha, version.githubRef)
        : null,
    commits: [],
    latestRelease: null,
    error,
  };
}

type GithubCommit = {
  sha?: string;
  commit?: { message?: string; author?: { date?: string } };
  html_url?: string;
};

type GithubCompare = {
  status?: string;
  ahead_by?: number;
  behind_by?: number;
  commits?: GithubCommit[];
};

type GithubRelease = {
  tag_name?: string;
  name?: string;
  html_url?: string;
  published_at?: string | null;
};

type GithubRef = {
  object?: { sha?: string };
};

async function githubJson<T>(
  url: string,
  fetchImpl: typeof fetch,
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": USER_AGENT,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    return {
      ok: false,
      status: response.status,
      message: body.slice(0, 200) || response.statusText || `HTTP ${response.status}`,
    };
  }
  const data = (await response.json()) as T;
  return { ok: true, data };
}

function summarizeCommits(repo: string, commits: GithubCommit[]): UpdateCommitSummary[] {
  const newestFirst = [...commits].reverse();
  return newestFirst.slice(0, MAX_COMMITS).map((commit) => {
    const sha = commit.sha ?? "unknown";
    const message = commit.commit?.message?.trim() || "(no message)";
    const title = message.split("\n")[0] ?? message;
    return {
      sha,
      shaShort: sha.slice(0, 7),
      title,
      url: commit.html_url || githubCommitUrl(repo, sha),
      authoredAt: commit.commit?.author?.date ?? null,
    };
  });
}

async function resolveLatestSha(
  version: InstanceVersion,
  fetchImpl: typeof fetch,
): Promise<{ sha: string | null; error: string | null }> {
  const refUrl = `https://api.github.com/repos/${version.githubRepo}/git/ref/heads/${encodeURIComponent(version.githubRef)}`;
  const ref = await githubJson<GithubRef>(refUrl, fetchImpl);
  if (ref.ok && ref.data.object?.sha) {
    return { sha: ref.data.object.sha, error: null };
  }

  const commitsUrl = `https://api.github.com/repos/${version.githubRepo}/commits?sha=${encodeURIComponent(version.githubRef)}&per_page=1`;
  const commits = await githubJson<GithubCommit[]>(commitsUrl, fetchImpl);
  if (commits.ok && Array.isArray(commits.data) && commits.data[0]?.sha) {
    return { sha: commits.data[0].sha, error: null };
  }

  const message = !ref.ok
    ? `GitHub ref lookup failed (${ref.status}): ${ref.message}`
    : !commits.ok
      ? `GitHub commits lookup failed (${commits.status}): ${commits.message}`
      : "Could not resolve latest commit on tracked branch";
  return { sha: null, error: message };
}

async function fetchLatestRelease(
  version: InstanceVersion,
  fetchImpl: typeof fetch,
): Promise<LatestReleaseSummary | null> {
  const url = `https://api.github.com/repos/${version.githubRepo}/releases/latest`;
  const result = await githubJson<GithubRelease>(url, fetchImpl);
  if (!result.ok || !result.data.tag_name) return null;
  const tag = result.data.tag_name;
  return {
    tag,
    name: result.data.name?.trim() || tag,
    url: result.data.html_url || githubReleaseUrl(version.githubRepo, tag),
    publishedAt: result.data.published_at ?? null,
  };
}

async function fetchCompare(
  version: InstanceVersion,
  latestSha: string,
  fetchImpl: typeof fetch,
): Promise<{ behindBy: number; commits: UpdateCommitSummary[]; error: string | null }> {
  if (version.gitSha === "unknown") {
    return {
      behindBy: 0,
      commits: [],
      error: "Current git SHA is unknown; rebuild with GITZMO_GIT_SHA to enable commit comparison",
    };
  }

  if (version.gitSha === latestSha || version.gitSha.startsWith(latestSha.slice(0, 7))) {
    return { behindBy: 0, commits: [], error: null };
  }

  const url = `https://api.github.com/repos/${version.githubRepo}/compare/${encodeURIComponent(version.gitSha)}...${encodeURIComponent(latestSha)}`;
  const result = await githubJson<GithubCompare>(url, fetchImpl);
  if (!result.ok) {
    return {
      behindBy: 0,
      commits: [],
      error: `GitHub compare failed (${result.status}): ${result.message}`,
    };
  }

  const behindBy =
    typeof result.data.ahead_by === "number"
      ? result.data.ahead_by
      : Array.isArray(result.data.commits)
        ? result.data.commits.length
        : 0;

  return {
    behindBy,
    commits: summarizeCommits(version.githubRepo, result.data.commits ?? []),
    error: null,
  };
}

/** Clear the in-process update cache (tests). */
export function clearUpdateCheckCache() {
  cache = null;
}

/**
 * Check GitHub (public API) for newer commits on the tracked branch and the latest release.
 * Results are cached in-process for GITZMO_UPDATE_CHECK_INTERVAL_MS (default 6h).
 */
export async function checkForUpdates(options: UpdateCheckOptions = {}): Promise<{
  version: InstanceVersion;
  checksEnabled: boolean;
  checkIntervalMs: number;
  result: UpdateCheckResult;
}> {
  const env = options.env ?? process.env;
  const version = getInstanceVersion(env);
  const checksEnabled = isUpdateCheckEnabled(env);
  const checkIntervalMs = getUpdateCheckIntervalMs(env);
  const now = options.now?.() ?? new Date();
  const checkedAt = now.toISOString();

  if (!checksEnabled) {
    return {
      version,
      checksEnabled,
      checkIntervalMs,
      result: emptyResult(checkedAt, "Update checks are disabled", version),
    };
  }

  if (!options.force && cache && cache.expiresAt > now.getTime()) {
    return {
      version,
      checksEnabled,
      checkIntervalMs,
      result: cache.result,
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;

  try {
    const [{ sha: latestSha, error: latestError }, latestRelease] = await Promise.all([
      resolveLatestSha(version, fetchImpl),
      fetchLatestRelease(version, fetchImpl),
    ]);

    if (!latestSha) {
      const result = emptyResult(checkedAt, latestError, version);
      result.latestRelease = latestRelease;
      cache = { expiresAt: now.getTime() + checkIntervalMs, result };
      return { version, checksEnabled, checkIntervalMs, result };
    }

    const compared = await fetchCompare(version, latestSha, fetchImpl);
    const updateAvailable = compared.behindBy > 0;
    const result: UpdateCheckResult = {
      checkedAt,
      behindBy: compared.behindBy,
      updateAvailable,
      latestSha,
      latestShaShort: latestSha.slice(0, 7),
      compareUrl: githubCompareUrl(version.githubRepo, version.gitSha, latestSha),
      commits: compared.commits,
      latestRelease,
      error: compared.error,
    };

    cache = { expiresAt: now.getTime() + checkIntervalMs, result };
    return { version, checksEnabled, checkIntervalMs, result };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Update check failed";
    const result = emptyResult(checkedAt, message, version);
    // Cache failures briefly so a flaky GitHub does not hammer the API.
    cache = { expiresAt: now.getTime() + Math.min(checkIntervalMs, 15 * 60 * 1000), result };
    return { version, checksEnabled, checkIntervalMs, result };
  }
}

export type UpdaterStatus = {
  configured: boolean;
  state: "idle" | "running" | "succeeded" | "failed" | "unavailable";
  phase: string | null;
  message: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  log: string[];
};

export function getUpdaterConfig(env: NodeJS.ProcessEnv = process.env): {
  configured: boolean;
  url: string | null;
  tokenConfigured: boolean;
} {
  const url = env.GITZMO_UPDATER_URL?.trim() || null;
  const tokenConfigured = Boolean(env.GITZMO_UPDATER_TOKEN?.trim());
  return {
    configured: Boolean(url && tokenConfigured),
    url,
    tokenConfigured,
  };
}

export function manualUpdateInstructions(env: NodeJS.ProcessEnv = process.env): {
  compose: string;
  gitCheckout: string;
} {
  const version = getInstanceVersion(env);
  const repo = version.githubRepo;
  return {
    compose: [
      "# Docker Compose (from the Gitzmo checkout on the host)",
      "cd /opt/gitzmo   # or your install path",
      "git fetch origin",
      `git checkout ${version.githubRef}`,
      `git pull --ff-only origin ${version.githubRef}`,
      "docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build",
      "",
      "# Migrations run via the migrate service before web/api/worker start.",
      `# Source: https://github.com/${repo}`,
    ].join("\n"),
    gitCheckout: [
      "# Git checkout (pnpm, without Docker)",
      "cd /path/to/gitzmo",
      "git fetch origin",
      `git checkout ${version.githubRef}`,
      `git pull --ff-only origin ${version.githubRef}`,
      "pnpm install --frozen-lockfile",
      "pnpm db:migrate",
      "pnpm build",
      "# Restart web, api, and worker processes (systemd, process manager, or your shell).",
    ].join("\n"),
  };
}
