import { describe, expect, it } from "vitest";
import { createApiApp } from "./app";

describe("GET /v1/server-time", () => {
  it("returns iso time and utc offset fields", async () => {
    const { app } = createApiApp({ webhookSecret: "test-secret" });
    const res = await app.request("/v1/server-time");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      iso: string;
      timezone: string;
      offsetMinutes: number;
      offsetLabel: string;
    };
    expect(Number.isNaN(Date.parse(body.iso))).toBe(false);
    expect(body.timezone.length).toBeGreaterThan(0);
    expect(typeof body.offsetMinutes).toBe("number");
    expect(body.offsetLabel).toMatch(/^UTC[+-]\d{2}:\d{2}$/);
  });
});
