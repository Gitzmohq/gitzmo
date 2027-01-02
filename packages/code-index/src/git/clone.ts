import { execFile, spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { promisify } from "node:util";
import { createConsoleLogger, redactSensitiveString } from "@gitzmo/observability";
import type { Octokit } from "@octokit/rest";

const execFileAsync = promisify(execFile);
const log = createConsoleLogger("code-index-git");

export type TreeBlob = {
  path: string;
  mode: string;
  sha: string;
  type: "blob" | "tree" | "commit";
  /** Byte size from the GitHub tree API, when available. */
  size?: number;
};

/** Git HTTP auth via env only. Never put the token in clone URLs or logs. */
export function gitAuthEnv(token: string): NodeJS.ProcessEnv {
  const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
  return {
    ...process.env,
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_COUNT: "2",
    GIT_CONFIG_KEY_0: "http.extraHeader",
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: Basic ${basic}`,
    GIT_CONFIG_KEY_1: "core.hooksPath",
    GIT_CONFIG_VALUE_1: "/dev/null",
  };
}

/** Disable promisor lazy fetches so missing blobs fail fast instead of hanging. */
export function withNoLazyFetch(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return {
    ...env,
    GIT_NO_LAZY_FETCH: "1",
  };
}

function gitReadEnv(token?: string): NodeJS.ProcessEnv {
  return withNoLazyFetch(token ? gitAuthEnv(token) : { ...process.env });
}

export async function cloneBareBlobless(options: {
  cloneUrl: string;
  branch: string;
  token: string;
  workDir: string;
}): Promise<{ gitDir: string }> {
  await mkdir(options.workDir, { recursive: true });
  const env = withNoLazyFetch(gitAuthEnv(options.token));
  await execFileAsync(
    "git",
    [
      "clone",
      "--bare",
      "--single-branch",
      "--filter=blob:none",
      "--branch",
      options.branch,
      options.cloneUrl,
      options.workDir,
    ],
    { env },
  );
  return { gitDir: options.workDir };
}

export async function cleanupWorkspace(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}

export async function gitExec(
  gitDir: string,
  args: string[],
  token?: string,
): Promise<{ stdout: string; stderr: string }> {
  const result = await execFileAsync("git", ["--git-dir", gitDir, ...args], {
    env: gitReadEnv(token),
    maxBuffer: 64 * 1024 * 1024,
  });
  return { stdout: String(result.stdout), stderr: String(result.stderr) };
}

export async function resolveHeadSha(
  gitDir: string,
  commitSha?: string,
  token?: string,
): Promise<string> {
  if (commitSha) return commitSha;
  const { stdout } = await gitExec(gitDir, ["rev-parse", "HEAD"], token);
  return stdout.trim();
}

/**
 * List blob entries at a commit. Uses plain `ls-tree -r` so a blobless clone
 * does not lazy-fetch file contents just to learn sizes.
 */
export async function listTreeBlobs(
  gitDir: string,
  commitSha: string,
  token?: string,
): Promise<TreeBlob[]> {
  const { stdout } = await gitExec(gitDir, ["ls-tree", "-r", commitSha], token);
  const blobs: TreeBlob[] = [];
  for (const line of stdout.split("\n")) {
    if (!line.trim()) continue;
    const match = line.match(/^(\d+)\s(\w+)\s([a-f0-9]{40})\t(.+)$/);
    if (!match) continue;
    const [, mode, type, sha, path] = match;
    if (type !== "blob") continue;
    blobs.push({
      path: path ?? "",
      mode: mode ?? "",
      sha: sha ?? "",
      type: "blob",
    });
  }
  return blobs;
}

/** Object IDs promised by the remote but not present locally. Does not fetch. */
export async function listMissingObjectIds(
  gitDir: string,
  token?: string,
  rev = "HEAD",
): Promise<Set<string>> {
  const { stdout } = await gitExec(
    gitDir,
    ["rev-list", "--objects", "--missing=print", "--no-object-names", rev],
    token,
  );
  const missing = new Set<string>();
  for (const line of stdout.split("\n")) {
    if (line.startsWith("?")) missing.add(line.slice(1).trim());
  }
  return missing;
}

/**
 * Prefetch blob object IDs in one promisor fetch so later cat-file reads stay local.
 * Mirrors git's internal promisor-remote fetch (noop negotiation + --stdin).
 */
export async function prefetchBlobs(
  gitDir: string,
  shas: string[],
  token?: string,
): Promise<{ requested: number; unique: number }> {
  const unique = [...new Set(shas.filter((sha) => /^[a-f0-9]{40}$/i.test(sha)))];
  if (unique.length === 0) return { requested: shas.length, unique: 0 };

  const env = token ? gitAuthEnv(token) : { ...process.env };

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      "git",
      [
        "--git-dir",
        gitDir,
        "-c",
        "fetch.negotiationAlgorithm=noop",
        "fetch",
        "origin",
        "--no-tags",
        "--no-write-fetch-head",
        "--recurse-submodules=no",
        "--filter=blob:none",
        "--stdin",
      ],
      {
        stdio: ["pipe", "pipe", "pipe"],
        env,
      },
    );

    let stderrBuf = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderrBuf += chunk.toString("utf8");
    });
    // Drain stdout so a chatty fetch cannot fill the pipe and deadlock.
    child.stdout.on("data", () => {});

    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        const detail = redactSensitiveString(stderrBuf.trim());
        reject(
          new Error(
            detail
              ? `git fetch (blob prefetch) exited with ${code}: ${detail}`
              : `git fetch (blob prefetch) exited with ${code}`,
          ),
        );
        return;
      }
      resolve();
    });

    const writeNext = (index: number) => {
      for (let i = index; i < unique.length; i += 1) {
        const ok = child.stdin.write(`${unique[i]}\n`);
        if (!ok) {
          child.stdin.once("drain", () => writeNext(i + 1));
          return;
        }
      }
      child.stdin.end();
    };
    writeNext(0);
  });

  return { requested: shas.length, unique: unique.length };
}

/**
 * Read sizes for object IDs that are already local. Uses `--batch-all-objects`
 * so missing promised blobs are omitted instead of triggering a fatal fetch.
 */
export async function batchCheckBlobSizes(
  gitDir: string,
  shas: string[],
  token?: string,
): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();
  if (shas.length === 0) return sizes;

  const wanted = new Set(shas);
  const { stdout } = await gitExec(
    gitDir,
    ["cat-file", "--batch-check", "--batch-all-objects"],
    token,
  );
  for (const line of stdout.split("\n")) {
    if (!line.trim()) continue;
    const parts = line.split(" ");
    const sha = parts[0] ?? "";
    if (!wanted.has(sha)) continue;
    const kind = parts[1] ?? "";
    if (kind !== "blob") continue;
    const size = Number.parseInt(parts[2] ?? "", 10);
    if (Number.isFinite(size) && size >= 0) sizes.set(sha, size);
  }
  return sizes;
}

export async function catBlob(gitDir: string, sha: string, token?: string): Promise<Buffer> {
  const { stdout } = await gitExec(gitDir, ["cat-file", "-p", sha], token);
  return Buffer.from(stdout, "utf8");
}

/**
 * Read blob contents via `git cat-file --batch` with lazy fetch disabled.
 * Missing blobs are skipped with a warning instead of hanging on network I/O.
 */
export async function fetchBlobBatch(
  gitDir: string,
  shas: string[],
  token?: string,
): Promise<Map<string, Buffer>> {
  const result = new Map<string, Buffer>();
  if (shas.length === 0) return result;

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const sha of shas) {
    if (seen.has(sha)) continue;
    seen.add(sha);
    unique.push(sha);
  }

  // With GIT_NO_LAZY_FETCH, cat-file fatals on the first missing oid instead of
  // printing "<oid> missing". Filter to local objects first.
  const localSizes = await batchCheckBlobSizes(gitDir, unique, token);
  const local = unique.filter((sha) => localSizes.has(sha));
  const missingCount = unique.length - local.length;
  if (local.length === 0) {
    if (missingCount > 0) {
      log.warn("skipped missing blobs after prefetch", { missingCount });
    }
    return result;
  }

  return new Promise((resolve, reject) => {
    const child = spawn("git", ["--git-dir", gitDir, "cat-file", "--batch"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: gitReadEnv(token),
    });
    let stdoutBuf = Buffer.alloc(0);
    let stderrBuf = "";
    let settled = false;

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      if (missingCount > 0) {
        log.warn("skipped missing blobs after prefetch", { missingCount });
      }
      resolve(result);
    };

    child.stderr.on("data", (chunk: Buffer) => {
      stderrBuf += chunk.toString("utf8");
    });

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutBuf = Buffer.concat([stdoutBuf, chunk]);
      for (;;) {
        const headerEnd = stdoutBuf.indexOf("\n");
        if (headerEnd < 0) break;
        const header = stdoutBuf.subarray(0, headerEnd).toString("utf8");

        if (header.trim() === "") {
          stdoutBuf = stdoutBuf.subarray(headerEnd + 1);
          break;
        }

        if (/\s(?:missing|ambiguous)$/.test(header)) {
          stdoutBuf = stdoutBuf.subarray(headerEnd + 1);
          continue;
        }

        const parts = header.split(" ");
        const sha = parts[0] ?? "";
        const kind = parts[1] ?? "";
        if (kind === "missing" || kind === "ambiguous") {
          stdoutBuf = stdoutBuf.subarray(headerEnd + 1);
          continue;
        }

        const size = Number.parseInt(parts[2] ?? "", 10);
        if (!Number.isFinite(size) || size < 0) {
          fail(new Error(`unexpected git cat-file header: ${redactSensitiveString(header)}`));
          child.kill("SIGTERM");
          return;
        }

        const bodyStart = headerEnd + 1;
        const bodyEnd = bodyStart + size;
        const trailerEnd = bodyEnd + 1;
        if (stdoutBuf.length < trailerEnd) break;

        result.set(sha, Buffer.from(stdoutBuf.subarray(bodyStart, bodyEnd)));
        stdoutBuf = stdoutBuf.subarray(trailerEnd);
      }

      if (stdoutBuf.length > 8 * 1024 * 1024 && stdoutBuf.indexOf("\n") < 0) {
        fail(new Error("git cat-file --batch produced an oversized headerless buffer"));
        child.kill("SIGTERM");
      }
    });

    child.on("error", fail);
    child.on("close", (code) => {
      if (settled) return;
      if (code !== 0 && code !== null) {
        const detail = redactSensitiveString(stderrBuf.trim());
        fail(
          new Error(
            detail
              ? `git cat-file --batch exited with ${code}: ${detail}`
              : `git cat-file --batch exited with ${code}`,
          ),
        );
        return;
      }
      succeed();
    });

    const writeNext = (index: number) => {
      for (let i = index; i < local.length; i += 1) {
        const ok = child.stdin.write(`${local[i]}\n`);
        if (!ok) {
          child.stdin.once("drain", () => writeNext(i + 1));
          return;
        }
      }
      child.stdin.end();
    };
    writeNext(0);
  });
}

export type GithubTreeEntry = TreeBlob;

export async function buildTreeFromGithubApi(
  octokit: Octokit,
  owner: string,
  repo: string,
  sha: string,
): Promise<TreeBlob[]> {
  const blobs: TreeBlob[] = [];

  async function walk(treeSha: string, _prefix: string) {
    const response = await octokit.rest.git.getTree({
      owner,
      repo,
      tree_sha: treeSha,
      recursive: "true",
    });
    for (const entry of response.data.tree) {
      if (entry.type === "blob" && entry.path && entry.sha) {
        blobs.push({
          path: entry.path,
          mode: entry.mode ?? "100644",
          sha: entry.sha,
          type: "blob",
          size: typeof entry.size === "number" ? entry.size : undefined,
        });
      }
    }
  }

  await walk(sha, "");
  return blobs;
}

export async function fetchBlobFromGithub(
  octokit: Octokit,
  owner: string,
  repo: string,
  sha: string,
): Promise<Buffer> {
  const response = await octokit.rest.git.getBlob({
    owner,
    repo,
    file_sha: sha,
  });
  const content = response.data.content;
  if (response.data.encoding === "base64") {
    return Buffer.from(content, "base64");
  }
  return Buffer.from(content, "utf8");
}

export function githubCloneUrl(owner: string, name: string): string {
  return `https://github.com/${owner}/${name}.git`;
}
