import { describe, expect, it } from "vitest";
import { getInstanceVersion, githubCommitUrl, githubCompareUrl } from "./version";

describe("getInstanceVersion", () => {
  it("returns defaults when env is empty", () => {
    const version = getInstanceVersion({});
    expect(version.version).toBe("0.0.0");
    expect(version.gitSha).toBe("unknown");
    expect(version.gitShaShort).toBe("unknown");
    expect(version.buildTime).toBeNull();
    expect(version.githubRepo).toBe("Gitzmohq/gitzmo");
    expect(version.githubRef).toBe("main");
  });

  it("reads baked build metadata", () => {
    const version = getInstanceVersion({
      GITZMO_VERSION: "0.2.0",
      GITZMO_GIT_SHA: "abcdef1234567890",
      GITZMO_BUILD_TIME: "2026-01-02T00:00:00.000Z",
      GITZMO_GITHUB_REPO: "acme/gitzmo",
      GITZMO_GITHUB_REF: "release",
    });
    expect(version).toEqual({
      version: "0.2.0",
      gitSha: "abcdef1234567890",
      gitShaShort: "abcdef1",
      buildTime: "2026-01-02T00:00:00.000Z",
      githubRepo: "acme/gitzmo",
      githubRef: "release",
    });
  });

  it("builds GitHub URLs", () => {
    expect(githubCommitUrl("Gitzmohq/gitzmo", "abc")).toBe(
      "https://github.com/Gitzmohq/gitzmo/commit/abc",
    );
    expect(githubCompareUrl("Gitzmohq/gitzmo", "aaa", "bbb")).toBe(
      "https://github.com/Gitzmohq/gitzmo/compare/aaa...bbb",
    );
  });
});
