import { describe, expect, it } from "vitest";
import { sanitizeSessionForClient, sessionPayloadHasToken } from "./sanitize-session";

describe("sanitizeSessionForClient", () => {
  it("strips session.session.token from loader / bootstrap payloads", () => {
    const raw = {
      user: { id: "u1", name: "Ada", email: "ada@example.com" },
      session: {
        id: "sess-1",
        token: "BETTER_AUTH_SESSION_TOKEN",
        userId: "u1",
        activeOrganizationId: "org-1",
      },
    };

    const sanitized = sanitizeSessionForClient(raw);
    expect(sessionPayloadHasToken(raw)).toBe(true);
    expect(sessionPayloadHasToken(sanitized)).toBe(false);
    expect(sanitized.session).toEqual({
      id: "sess-1",
      userId: "u1",
      activeOrganizationId: "org-1",
    });
    expect(sanitized.user).toEqual(raw.user);
    // Original object is not mutated.
    expect(raw.session.token).toBe("BETTER_AUTH_SESSION_TOKEN");
  });

  it("passes through null sessions and payloads without a token", () => {
    expect(sanitizeSessionForClient(null)).toBeNull();
    const alreadySafe = {
      user: { id: "u1" },
      session: { id: "sess-1", userId: "u1" },
    };
    expect(sanitizeSessionForClient(alreadySafe)).toEqual(alreadySafe);
  });
});
