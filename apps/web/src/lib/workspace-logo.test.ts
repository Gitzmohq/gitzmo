import { describe, expect, it } from "vitest";
import {
  validateWorkspaceLogoUpload,
  WORKSPACE_LOGO_MAX_BYTES,
  workspaceLogoPublicPath,
} from "./workspace-logo";

describe("workspace logo helpers", () => {
  it("accepts supported image types under the size cap", () => {
    expect(validateWorkspaceLogoUpload({ contentType: "image/png", byteLength: 1024 })).toEqual({
      ok: true,
      contentType: "image/png",
    });
  });

  it("rejects unsupported types and oversized files", () => {
    expect(
      validateWorkspaceLogoUpload({ contentType: "image/svg+xml", byteLength: 100 }),
    ).toMatchObject({ ok: false });
    expect(
      validateWorkspaceLogoUpload({
        contentType: "image/png",
        byteLength: WORKSPACE_LOGO_MAX_BYTES + 1,
      }),
    ).toMatchObject({ ok: false });
  });

  it("builds a stable public path with optional cache buster", () => {
    expect(workspaceLogoPublicPath("org_1")).toBe("/api/workspace-logo/org_1");
    expect(workspaceLogoPublicPath("org_1", 42)).toBe("/api/workspace-logo/org_1?v=42");
  });
});
