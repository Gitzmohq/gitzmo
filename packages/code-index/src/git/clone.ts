import { execFile, spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { promisify } from "node:util";
import { redactSensitiveString } from "@gitzmo/observability";
import type { Octokit } from "@octokit/rest";

const execFileAsync = promisify(execFile);

export type TreeBlob = {
  path: string;
  mode: string;
  sha: string;
  type: "blob" | "tree" | "commit";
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
): Promise<{ stdout: string; stderr: string }> {
  const env = token ? gitAuthEnv(token) : process.env;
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

export async function listTreeBlobs(gitDir: string, commitSha: string): Promise<TreeBlob[]> {
  const { stdout } = await gitExec(gitDir, ["ls-tree", "-r", commitSha]);
  const blobs: TreeBlob[] = [];
  for (const line of stdout.split("\n")) {
    if (!line.trim()) continue;
    const match = line.match(/^(\d+)\s(\w+)\s([a-f0-9]{40})\t(.+)$/);
    if (!match) continue;
    const [, mode, type, sha, path] = match;
    if (type === "blob") {
      blobs.push({ path: path ?? "", mode: mode ?? "", sha: sha ?? "", type: "blob" });
    }
  }
  return blobs;
}

export async function catBlob(gitDir: string, sha: string, token?: string): Promise<Buffer> {
  const { stdout } = await gitExec(gitDir, ["cat-file", "-p", sha], token);
  return Buffer.from(stdout, "utf8");
}

export async function fetchBlobBatch(
  gitDir: string,
  shas: string[],
  token?: string,
): Promise<Map<string, Buffer>> {
  const result = new Map<string, Buffer>();
  if (shas.length === 0) return result;

  return new Promise((resolve, reject) => {
    const child = spawn("git", ["--git-dir", gitDir, "cat-file", "--batch"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: token ? gitAuthEnv(token) : process.env,
    });
    let stdoutBuf = Buffer.alloc(0);
    let stderrBuf = "";
    const pending = new Map<string, { size: number; chunks: Buffer[] }>();

    child.stderr.on("data", (chunk: Buffer) => {
      stderrBuf += chunk.toString("utf8");
    });

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutBuf = Buffer.concat([stdoutBuf, chunk]);
      for (;;) {
        const headerEnd = stdoutBuf.indexOf("\n");
        if (headerEnd < 0) break;
        const header = stdoutBuf.subarray(0, headerEnd).toString("utf8");
        if (header.startsWith("dead")) {
          stdoutBuf = stdoutBuf.subarray(headerEnd + 1);
          continue;
        }
        if (header.trim() === "") {
          stdoutBuf = stdoutBuf.subarray(headerEnd + 1);
          break;
        }
        const parts = header.split(" ");
        const sha = parts[0] ?? "";
        const size = Number.parseInt(parts[2] ?? "0", 10);
        const bodyStart = headerEnd + 1;
        const bodyEnd = bodyStart + size;
        const trailerEnd = bodyEnd + 1;
        if (stdoutBuf.length < trailerEnd) break;
        const body = stdoutBuf.subarray(bodyStart, bodyEnd);
        result.set(sha, body);
        stdoutBuf = stdoutBuf.subarray(trailerEnd);
      }
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        const detail = redactSensitiveString(stderrBuf.trim());
        reject(
          new Error(
            detail
              ? `git cat-file --batch exited with ${code}: ${detail}`
              : `git cat-file --batch exited with ${code}`,
          ),
        );
        return;
      }
      resolve(result);
    });

    for (const sha of shas) {
      pending.set(sha, { size: 0, chunks: [] });
      child.stdin.write(`${sha}\n`);
    }
    child.stdin.end();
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
