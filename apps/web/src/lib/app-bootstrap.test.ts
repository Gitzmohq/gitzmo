import { describe, expect, it } from "vitest";
import {
  type AppBootstrapData,
  gateAppBootstrap,
  organizationsFromParallelBootstrap,
} from "./app-bootstrap";
import { sessionPayloadHasToken } from "./sanitize-session";

function bootstrapFixture(overrides: Partial<AppBootstrapData> = {}): AppBootstrapData {
  return {
    session: {
      user: { id: "u1", name: "Ada", email: "ada@example.com" },
      session: { id: "sess-1", userId: "u1" },
    },
    organizations: [{ id: "org1", name: "Acme", slug: "acme" }],
    betaNotice: false,
    instanceVersion: "0.0.0",
    ...overrides,
  };
}

describe("gateAppBootstrap", () => {
  it("rejects unauthenticated bootstrap with no user data", () => {
    const gated = gateAppBootstrap(
      bootstrapFixture({
        session: null,
        organizations: [{ id: "org1", name: "Acme", slug: "acme" }],
      }),
    );
    expect(gated).toEqual({ ok: false, reason: "unauthenticated" });
    expect("session" in gated).toBe(false);
    expect("organizations" in gated).toBe(false);
  });

  it("rejects authenticated users with zero organizations", () => {
    const gated = gateAppBootstrap(bootstrapFixture({ organizations: [] }));
    expect(gated).toEqual({ ok: false, reason: "no-organizations" });
  });

  it("allows authenticated bootstrap and never includes a session token", () => {
    const gated = gateAppBootstrap(bootstrapFixture());
    expect(gated.ok).toBe(true);
    if (!gated.ok) return;
    expect(gated.session.user.email).toBe("ada@example.com");
    expect(sessionPayloadHasToken(gated.session)).toBe(false);
  });
});

describe("organizationsFromParallelBootstrap", () => {
  it("returns an empty list when there is no session even if list failed", () => {
    expect(
      organizationsFromParallelBootstrap(null, {
        ok: false,
        error: new Error("db down"),
      }),
    ).toEqual([]);
  });

  it("returns orgs for a signed-in user", () => {
    expect(
      organizationsFromParallelBootstrap(
        { user: { id: "u1" } },
        { ok: true, orgs: [{ id: "org1", slug: "acme" }] },
      ),
    ).toEqual([{ id: "org1", slug: "acme" }]);
  });

  it("propagates listOrganizations errors for a signed-in user", () => {
    expect(() =>
      organizationsFromParallelBootstrap(
        { user: { id: "u1" } },
        { ok: false, error: new Error("transient neon failure") },
      ),
    ).toThrow("transient neon failure");
  });
});
