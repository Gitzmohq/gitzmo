import { describe, expect, it } from "vitest";
import { resolveShellPageTitle } from "./shell-page-title";

describe("resolveShellPageTitle", () => {
  it("titles gallery workspace pages", () => {
    expect(resolveShellPageTitle("/ui-gallery/workspace-pulls", "acme", null).label).toBe(
      "Pull requests",
    );
    expect(resolveShellPageTitle("/ui-gallery/workspace-bugs", "acme", null).label).toBe("Bugs");
    expect(resolveShellPageTitle("/ui-gallery/workspace-reviews", "acme", null).label).toBe(
      "Reviews",
    );
    expect(resolveShellPageTitle("/ui-gallery/workspace-health", "acme", null).label).toBe(
      "Code health",
    );
    expect(resolveShellPageTitle("/ui-gallery/workspace-people", "acme", null).label).toBe(
      "People",
    );
    expect(resolveShellPageTitle("/ui-gallery/inbox", "acme", null).label).toBe("Inbox");
  });

  it("titles org workspace pages", () => {
    expect(resolveShellPageTitle("/acme/pulls", "acme", null).label).toBe("Pull requests");
    expect(resolveShellPageTitle("/acme/bugs", "acme", null).label).toBe("Bugs");
    expect(resolveShellPageTitle("/acme/reviews", "acme", null).label).toBe("Reviews");
    expect(resolveShellPageTitle("/acme/health", "acme", null).label).toBe("Code health");
    expect(resolveShellPageTitle("/acme/people", "acme", null).label).toBe("People");
  });

  it("keeps repos and overview titles", () => {
    expect(resolveShellPageTitle("/acme", "acme", null).label).toBe("Overview");
    expect(resolveShellPageTitle("/acme/repos", "acme", null).label).toBe("Repositories");
    expect(resolveShellPageTitle("/acme/repos/r1", "acme", "acme/platform").label).toBe(
      "acme/platform",
    );
  });
});
