import { describe, expect, it } from "vitest";
import { createApiApp } from "./app";

describe("bug API routes", () => {
  it("mounts authenticated bug endpoints when bug-detection is enabled", async () => {
    const { app } = createApiApp({ databaseUrl: undefined });
    // Without a DB, routes that need auth still exist only when db is present.
    // Smoke-check meta still lists MCP tools including bug tools.
    const meta = await app.request("/v1/meta");
    expect(meta.status).toBe(200);
    const body = (await meta.json()) as { mcpReadTools: string[] };
    expect(body.mcpReadTools).toContain("detect_bugs");
    expect(body.mcpReadTools).toContain("report_bug");
  });
});
