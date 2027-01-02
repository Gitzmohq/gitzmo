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
  /** Byte size from `git ls-tree -l`, when available. */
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

export async function cloneBareBlobless(options: {
  cloneUrl: string;
  branch: string;
  token: string;
  workDir: string;
}): Promise<{ gitDir: string }> {
  await mkdir(options.workDir, { recursive: true });
  const env = gitAuthEnv(options.token);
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
  options?: { noLazyFetch?: boolean },
): Promise<{ stdout: string; stderr: string }> {
  let env = token ? gitAuthEnv(token) : { ...process.env };
  if (options?.noLazyFetch) env = withNoLazyFetch(env);
  const result = await execFileAsync("git", ["--git-dir", gitDir, ...args], {
    env,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { stdout: String(result.stdout), stderr: String(result.stderr) };
}

export async function resolveHeadSha(gitDir: string, commitSha?: string): Promise<string> {
  if (commitSha) return commitSha;
  const { stdout } = await gitExec(gitDir, ["rev-parse", "HEAD"]);
  return stdout.trim();
}

/**
 * List blob entries at a commit. Uses `ls-tree -r -l` so callers can skip
 * oversized files before prefetching contents.
 */
export async function listTreeBlobs(gitDir: string, commitSha: string): Promise<TreeBlob[]> {
  const { stdout } = await gitExec(gitDir, ["ls-tree", "-r", "-l", commitSha]);
  const blobs: TreeBlob[] = [];
  for (const line of stdout.split("\n")) {
    if (!line.trim()) continue;
    // With -l: <mode> SP <type> SP <object> SP <size> TAB <file>
    // Size may be "-" for non-blobs; we only keep blobs.
    const match = line.match(/^(\d+)\s(\w+)\s([a-f0-9]{40})\s+(\d+|-)\t(.+)$/);
    if (!match) continue;
    const [, mode, type, sha, sizeRaw, path] = match;
    if (type !== "blob") continue;
    const size = sizeRaw === "-" ? undefined : Number.parseInt(sizeRaw ?? "", 10);
    blobs.push({
      path: path ?? "",
      mode: mode ?? "",
      sha: sha ?? "",
      type: "blob",
      size: Number.isFinite(size) ? size : undefined,
    });
  }
  return blobs;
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

export async function catBlob(gitDir: string, sha: string, token?: string): Promise<Buffer> {
  const { stdout } = await gitExec(gitDir, ["cat-file", "-p", sha], token, { noLazyFetch: true });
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

  // Preserve order but avoid asking cat-file for the same oid twice.
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const sha of shas) {
    if (seen.has(sha)) continue;
    seen.add(sha);
    unique.push(sha);
  }

  return new Promise((resolve, reject) => {
    const env = withNoLazyFetch(token ? gitAuthEnv(token) : process.env);
    const child = spawn("git", ["--git-dir", gitDir, "cat-file", "--batch"], {
      stdio: ["pipe", "pipe", "pipe"],
      env,
    });
    let stdoutBuf = Buffer.alloc(0);
    let stderrBuf = "";
    let settled = false;
    let missingCount = 0;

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

        // Missing or ambiguous: "<oid> missing" / "<oid> ambiguous"
        if (/\s(?:missing|ambiguous)$/.test(header)) {
          missingCount += 1;
          stdoutBuf = stdoutBuf.subarray(headerEnd + 1);
          continue;
        }

        const parts = header.split(" ");
        const sha = parts[0] ?? "";
        const kind = parts[1] ?? "";
        if (kind === "missing" || kind === "ambiguous") {
          missingCount += 1;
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
        const trailerEnd = bodyEnd + 1; // trailing LF after the payload
        if (stdoutBuf.length < trailerEnd) break;

        // Copy out of the sliding buffer so we can release the prefix.
        result.set(sha, Buffer.from(stdoutBuf.subarray(bodyStart, bodyEnd)));
        stdoutBuf = stdoutBuf.subarray(trailerEnd);
      }

      // Cap retained buffer growth if git emits unexpected data.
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
