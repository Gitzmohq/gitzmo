import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { fetchBlobBatch, gitAuthEnv, listTreeBlobs, prefetchBlobs, withNoLazyFetch } from "./clone";

const execFileAsync = promisify(execFile);

const tempDirs: string[] = [];

afterEach(async () => {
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
  async function createPartialCloneFixture() {
    const root = await tempDir("gitzmo-prefetch-");
    const src = join(root, "src");
    const server = join(root, "server.git");
    const client = join(root, "client.git");

    await git(root, ["init", "-q", src]);
    await git(src, ["config", "uploadpack.allowfilter", "1"]);
    await git(src, ["config", "uploadpack.allowanysha1inwant", "1"]);

    await writeFile(join(src, "a.ts"), "export const a = 1;\n");
    await writeFile(join(src, "b.ts"), "export const b = 2;\n");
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

    const { stdout: headOut } = await execFileAsync("git", [
      "--git-dir",
      client,
      "rev-parse",
      "HEAD",
    ]);
    const head = headOut.trim();
    const tree = await listTreeBlobs(client, head);
    const tsBlobs = tree.filter((b) => b.path.endsWith(".ts"));
    const big = tree.find((b) => b.path === "big.bin");

    return { client, tree, tsBlobs, big };
  }

  it("lists blob sizes from ls-tree -l", async () => {
    const { tree, big } = await createPartialCloneFixture();
    expect(tree.length).toBeGreaterThanOrEqual(3);
    expect(big?.size).toBe(2048);
    for (const blob of tree.filter((b) => b.path.endsWith(".ts"))) {
      expect(blob.size).toBeGreaterThan(0);
    }
  });

  it("bulk-prefetches blobs so cat-file works with GIT_NO_LAZY_FETCH", async () => {
    const { client, tsBlobs } = await createPartialCloneFixture();
    const shas = tsBlobs.map((b) => b.sha);

    const prefetch = await prefetchBlobs(client, shas);
    expect(prefetch.unique).toBe(shas.length);

    const after = await fetchBlobBatch(client, shas);
    expect(after.size).toBe(shas.length);
    for (const blob of tsBlobs) {
      const body = after.get(blob.sha);
      expect(body).toBeInstanceOf(Buffer);
      expect(body?.toString("utf8")).toContain("export const");
    }
  });

  it("skips missing oids instead of rejecting the whole batch", async () => {
    const { client, tsBlobs } = await createPartialCloneFixture();
    await prefetchBlobs(
      client,
      tsBlobs.map((b) => b.sha),
    );
    const fake = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const result = await fetchBlobBatch(client, [...tsBlobs.map((b) => b.sha), fake]);
    expect(result.size).toBe(tsBlobs.length);
    expect(result.has(fake)).toBe(false);
  });
});
