import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { parseSource } from "../parse";
import {
  batchCheckBlobSizes,
  fetchBlobBatch,
  gitAuthEnv,
  gitExec,
  listMissingObjectIds,
  listTreeBlobs,
  prefetchBlobs,
  withNoLazyFetch,
} from "./clone";
import { computeHistoryMetrics, historyLogArgs, parseRawLog } from "./history";

const execFileAsync = promisify(execFile);

const tempDirs: string[] = [];
const previousTrace = process.env.GIT_TRACE2_EVENT;

afterEach(async () => {
  if (previousTrace === undefined) delete process.env.GIT_TRACE2_EVENT;
  else process.env.GIT_TRACE2_EVENT = previousTrace;
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function git(cwd: string, args: string[]) {
  await execFileAsync("git", args, {
    cwd,
    env: {
      ...process.env,
      GIT_CONFIG_COUNT: "2",
      GIT_CONFIG_KEY_0: "user.email",
      GIT_CONFIG_VALUE_0: "test@example.com",
      GIT_CONFIG_KEY_1: "user.name",
      GIT_CONFIG_VALUE_1: "Test",
    },
  });
}

async function countFetchCommands(tracePath: string): Promise<number> {
  let raw = "";
  try {
    raw = await readFile(tracePath, "utf8");
  } catch {
    return 0;
  }
  let count = 0;
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as { event?: string; name?: string };
    if (row.event === "cmd_name" && row.name === "fetch") count += 1;
  }
  return count;
}

describe("gitAuthEnv", () => {
  it("uses Basic x-access-token auth via http.extraHeader", () => {
    const token = "ghs_test_installation_token";
    const env = gitAuthEnv(token);

    expect(env.GIT_TERMINAL_PROMPT).toBe("0");
    expect(env.GIT_CONFIG_KEY_0).toBe("http.extraHeader");
    expect(env.GIT_CONFIG_VALUE_0).toBe(
      `AUTHORIZATION: Basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`,
    );
    expect(env.GIT_CONFIG_VALUE_0?.toLowerCase()).not.toContain("bearer");
    expect(JSON.stringify(env)).not.toContain(token);
  });

  it("keeps the token out of clone-style URL fields", () => {
    const env = gitAuthEnv("secret-token-value");
    for (const [key, value] of Object.entries(env)) {
      if (typeof value !== "string") continue;
      if (key === "GIT_CONFIG_VALUE_0") {
        expect(value).toMatch(/^AUTHORIZATION: Basic [A-Za-z0-9+/=]+$/);
        expect(value).not.toContain("secret-token-value");
        continue;
      }
      expect(value).not.toContain("secret-token-value");
      expect(value).not.toMatch(/x-access-token:secret/);
    }
  });
});

describe("withNoLazyFetch", () => {
  it("sets GIT_NO_LAZY_FETCH without dropping auth headers", () => {
    const env = withNoLazyFetch(gitAuthEnv("tok"));
    expect(env.GIT_NO_LAZY_FETCH).toBe("1");
    expect(env.GIT_CONFIG_KEY_0).toBe("http.extraHeader");
  });
});

describe("partial clone blob prefetch", () => {
  async function createFreshBloblessClone() {
    const root = await tempDir("gitzmo-prefetch-");
    const src = join(root, "src");
    const server = join(root, "server.git");
    const client = join(root, "client.git");
    const listTrace = join(root, "list.trace");
    const prefetchTrace = join(root, "prefetch.trace");
    const readTrace = join(root, "read.trace");

    await git(root, ["init", "-q", src]);
    await git(src, ["config", "uploadpack.allowfilter", "1"]);
    await git(src, ["config", "uploadpack.allowanysha1inwant", "1"]);

    await writeFile(join(src, "a.ts"), "export const a = 1;\n");
    await writeFile(join(src, "b.ts"), "export const b = 2;\n");
    await writeFile(join(src, "c.ts"), "export const c = 3;\n");
    await writeFile(join(src, "big.bin"), Buffer.alloc(2048, 7));
    await git(src, ["add", "."]);
    await git(src, ["commit", "-qm", "init"]);

    await git(root, ["clone", "--bare", "--quiet", src, server]);
    await git(server, ["config", "uploadpack.allowfilter", "1"]);
    await git(server, ["config", "uploadpack.allowanysha1inwant", "1"]);

    await git(root, [
      "clone",
      "--bare",
      "--quiet",
      "--filter=blob:none",
      `file://${server}`,
      client,
    ]);

    const { stdout: headOut } = await execFileAsync(
      "git",
      ["--git-dir", client, "rev-parse", "HEAD"],
      { env: withNoLazyFetch() },
    );
    const head = headOut.trim();
    const missing = await listMissingObjectIds(client);
    expect(missing.size).toBeGreaterThanOrEqual(4);

    return { client, head, missing, listTrace, prefetchTrace, readTrace };
  }

  it("lists tree entries without fetching blobs from a fresh blobless clone", async () => {
    const { client, head, missing, listTrace } = await createFreshBloblessClone();
    process.env.GIT_TRACE2_EVENT = listTrace;

    const tree = await listTreeBlobs(client, head);
    expect(tree.length).toBeGreaterThanOrEqual(4);
    expect(tree.every((blob) => blob.size === undefined)).toBe(true);
    expect(await countFetchCommands(listTrace)).toBe(0);

    const missingAfter = await listMissingObjectIds(client);
    expect(missingAfter.size).toBe(missing.size);
  });

  it("hydrates selected blobs with exactly one bulk fetch", async () => {
    const { client, head, prefetchTrace, readTrace } = await createFreshBloblessClone();
    const tree = await listTreeBlobs(client, head);
    const tsBlobs = tree.filter((blob) => blob.path.endsWith(".ts"));
    const big = tree.find((blob) => blob.path === "big.bin");
    const shas = tsBlobs.map((blob) => blob.sha);
    expect(shas).toHaveLength(3);

    const missingBefore = await listMissingObjectIds(client);
    for (const sha of shas) expect(missingBefore.has(sha)).toBe(true);
    if (big) expect(missingBefore.has(big.sha)).toBe(true);

    process.env.GIT_TRACE2_EVENT = prefetchTrace;
    const prefetch = await prefetchBlobs(client, shas);
    expect(prefetch.unique).toBe(3);
    expect(await countFetchCommands(prefetchTrace)).toBe(1);

    const missingAfterPrefetch = await listMissingObjectIds(client);
    for (const sha of shas) expect(missingAfterPrefetch.has(sha)).toBe(false);
    if (big) expect(missingAfterPrefetch.has(big.sha)).toBe(true);

    const sizes = await batchCheckBlobSizes(client, shas);
    for (const sha of shas) expect(sizes.get(sha)).toBeGreaterThan(0);

    process.env.GIT_TRACE2_EVENT = readTrace;
    const after = await fetchBlobBatch(client, shas);
    expect(await countFetchCommands(readTrace)).toBe(0);
    expect(after.size).toBe(3);
    for (const blob of tsBlobs) {
      const body = after.get(blob.sha);
      expect(body).toBeInstanceOf(Buffer);
      expect(body?.toString("utf8")).toContain("export const");
    }
  });

  it("skips missing oids instead of rejecting the whole batch", async () => {
    const { client, head } = await createFreshBloblessClone();
    const tree = await listTreeBlobs(client, head);
    const tsBlobs = tree.filter((blob) => blob.path.endsWith(".ts"));
    await prefetchBlobs(
      client,
      tsBlobs.map((blob) => blob.sha),
    );
    const fake = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const result = await fetchBlobBatch(client, [...tsBlobs.map((blob) => blob.sha), fake]);
    expect(result.size).toBe(tsBlobs.length);
    expect(result.has(fake)).toBe(false);
  });

  it("indexes a blobless clone with an older rename without failing history", async () => {
    const root = await tempDir("gitzmo-rename-");
    const src = join(root, "src");
    const server = join(root, "server.git");
    const client = join(root, "client.git");
    const listTrace = join(root, "list.trace");
    const prefetchTrace = join(root, "prefetch.trace");
    const historyTrace = join(root, "history.trace");

    await git(root, ["init", "-q", src]);
    await git(src, ["config", "uploadpack.allowfilter", "1"]);
    await git(src, ["config", "uploadpack.allowanysha1inwant", "1"]);

    const original = Array.from({ length: 40 }, (_, i) => `export const line${i} = ${i};`).join(
      "\n",
    );
    await writeFile(join(src, "old.ts"), `${original}\n`);
    await writeFile(join(src, "keep.ts"), "export const keep = 1;\n");
    await git(src, ["add", "."]);
    await git(src, ["commit", "-qm", "init"]);

    await git(src, ["mv", "old.ts", "new.ts"]);
    await writeFile(join(src, "new.ts"), `${original}\nexport const extra = 2;\n`);
    await git(src, ["add", "."]);
    await git(src, ["commit", "-qm", "rename with small edit"]);

    await writeFile(join(src, "keep.ts"), "export const keep = 2;\n");
    await git(src, ["add", "keep.ts"]);
    await git(src, ["commit", "-qm", "later"]);

    await git(root, ["clone", "--bare", "--quiet", src, server]);
    await git(server, ["config", "uploadpack.allowfilter", "1"]);
    await git(server, ["config", "uploadpack.allowanysha1inwant", "1"]);
    await git(root, [
      "clone",
      "--bare",
      "--quiet",
      "--filter=blob:none",
      `file://${server}`,
      client,
    ]);

    const { stdout: headOut } = await execFileAsync(
      "git",
      ["--git-dir", client, "rev-parse", "HEAD"],
      { env: withNoLazyFetch() },
    );
    const head = headOut.trim();

    process.env.GIT_TRACE2_EVENT = listTrace;
    const tree = await listTreeBlobs(client, head);
    expect(await countFetchCommands(listTrace)).toBe(0);

    const currentShas = tree.filter((blob) => blob.path.endsWith(".ts")).map((blob) => blob.sha);
    process.env.GIT_TRACE2_EVENT = prefetchTrace;
    await prefetchBlobs(client, currentShas);
    expect(await countFetchCommands(prefetchTrace)).toBe(1);

    const contents = await fetchBlobBatch(client, currentShas);
    let parsed = 0;
    for (const blob of tree) {
      const body = contents.get(blob.sha);
      if (!body) continue;
      if (parseSource(blob.path, body.toString("utf8"))) parsed += 1;
    }
    expect(parsed).toBe(2);

    await expect(
      execFileAsync("git", ["--git-dir", client, "log", "--first-parent", "-M", "--raw", head], {
        env: withNoLazyFetch(),
      }),
    ).rejects.toThrow(/could not fetch|lazy fetching disabled/);

    process.env.GIT_TRACE2_EVENT = historyTrace;
    const { stdout } = await gitExec(client, historyLogArgs(head));
    expect(await countFetchCommands(historyTrace)).toBe(0);
    const history = computeHistoryMetrics(parseRawLog(stdout));
    expect(history.churnByPath.has("new.ts")).toBe(true);
    expect(history.churnByPath.has("keep.ts")).toBe(true);

    const status = parsed === 2 ? "ready" : "error";
    expect(status).toBe("ready");
  });
});
