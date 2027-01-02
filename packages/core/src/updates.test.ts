import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkForUpdates,
  clearUpdateCheckCache,
  getUpdateCheckIntervalMs,
  getUpdaterConfig,
  isUpdateCheckEnabled,
  manualUpdateInstructions,
} from "./updates";

afterEach(() => {
  clearUpdateCheckCache();
  vi.restoreAllMocks();
});

describe("update check config", () => {
  it("enables checks by default and respects off switch", () => {
    expect(isUpdateCheckEnabled({})).toBe(true);
    expect(isUpdateCheckEnabled({ GITZMO_UPDATE_CHECK_ENABLED: "0" })).toBe(false);
    expect(isUpdateCheckEnabled({ GITZMO_UPDATE_CHECK_ENABLED: "false" })).toBe(false);
    expect(isUpdateCheckEnabled({ GITZMO_UPDATE_CHECK_ENABLED: "1" })).toBe(true);
  });

  it("parses interval with a one-minute floor", () => {
    expect(getUpdateCheckIntervalMs({})).toBe(6 * 60 * 60 * 1000);
    expect(getUpdateCheckIntervalMs({ GITZMO_UPDATE_CHECK_INTERVAL_MS: "120000" })).toBe(120000);
    expect(getUpdateCheckIntervalMs({ GITZMO_UPDATE_CHECK_INTERVAL_MS: "500" })).toBe(
      6 * 60 * 60 * 1000,
    );
  });

  it("requires updater url and token", () => {
    expect(getUpdaterConfig({})).toEqual({
      configured: false,
      url: null,
      tokenConfigured: false,
    });
    expect(
      getUpdaterConfig({
        GITZMO_UPDATER_URL: "http://updater:9090",
        GITZMO_UPDATER_TOKEN: "secret",
      }),
    ).toEqual({
      configured: true,
      url: "http://updater:9090",
      tokenConfigured: true,
    });
  });

  it("returns copyable manual instructions", () => {
    const instructions = manualUpdateInstructions({
      GITZMO_GITHUB_REPO: "Gitzmohq/gitzmo",
      GITZMO_GITHUB_REF: "main",
    });
    expect(instructions.compose).toContain("git pull --ff-only origin main");
    expect(instructions.compose).toContain("docker compose");
    expect(instructions.gitCheckout).toContain("pnpm db:migrate");
  });
});

describe("checkForUpdates", () => {
  it("skips network when checks are disabled", async () => {
    const fetchImpl = vi.fn();
    const { result, checksEnabled } = await checkForUpdates({
      env: { GITZMO_UPDATE_CHECK_ENABLED: "0" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(checksEnabled).toBe(false);
    expect(result.error).toMatch(/disabled/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reports behind-by from GitHub compare", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/git/ref/heads/")) {
        return Response.json({ object: { sha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" } });
      }
      if (url.includes("/releases/latest")) {
        return Response.json({
          tag_name: "v0.2.0",
          name: "v0.2.0",
          html_url: "https://github.com/Gitzmohq/gitzmo/releases/tag/v0.2.0",
          published_at: "2026-01-01T00:00:00Z",
        });
      }
      if (url.includes("/compare/")) {
        return Response.json({
          ahead_by: 2,
          behind_by: 0,
          commits: [
            {
              sha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
              commit: { message: "first\nbody", author: { date: "2026-01-01T01:00:00Z" } },
              html_url:
                "https://github.com/Gitzmohq/gitzmo/commit/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            },
            {
              sha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
              commit: { message: "second", author: { date: "2026-01-01T02:00:00Z" } },
              html_url:
                "https://github.com/Gitzmohq/gitzmo/commit/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
            },
          ],
        });
      }
      return new Response("not found", { status: 404 });
    });

    const { result } = await checkForUpdates({
      env: {
        GITZMO_GIT_SHA: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        GITZMO_VERSION: "0.1.0",
      },
      fetchImpl: fetchImpl as unknown as typeof fetch,
      force: true,
      now: () => new Date("2026-01-02T12:00:00.000Z"),
    });

    expect(result.updateAvailable).toBe(true);
    expect(result.behindBy).toBe(2);
    expect(result.latestShaShort).toBe("bbbbbbb");
    expect(result.commits[0]?.title).toBe("second");
    expect(result.latestRelease?.tag).toBe("v0.2.0");
    expect(result.error).toBeNull();
  });

  it("reuses cache until force refresh", async () => {
    let calls = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      calls += 1;
      const url = String(input);
      if (url.includes("/git/ref/heads/")) {
        return Response.json({ object: { sha: "cccccccccccccccccccccccccccccccccccccccc" } });
      }
      if (url.includes("/releases/latest")) {
        return new Response("", { status: 404 });
      }
      if (url.includes("/compare/")) {
        return Response.json({ ahead_by: 1, commits: [] });
      }
      return new Response("not found", { status: 404 });
    });

    const env = { GITZMO_GIT_SHA: "dddddddddddddddddddddddddddddddddddddddd" };
    const first = await checkForUpdates({
      env,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      force: true,
    });
    const second = await checkForUpdates({
      env,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(second.result.checkedAt).toBe(first.result.checkedAt);
    const beforeForce = calls;
    await checkForUpdates({
      env,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      force: true,
    });
    expect(calls).toBeGreaterThan(beforeForce);
  });
});
