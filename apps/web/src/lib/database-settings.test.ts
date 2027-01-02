import { canManageDatabaseSettings } from "@gitzmo/auth";
import { maskDatabaseUrl, validateDatabaseUrlFormat } from "@gitzmo/config";
import { describe, expect, it } from "vitest";
import { manualDatabaseUrlCommand } from "./database-settings-shared";

describe("database settings authorization helpers", () => {
  it("allows admins and owners only", () => {
    expect(canManageDatabaseSettings("member")).toBe(false);
    expect(canManageDatabaseSettings("reviewer")).toBe(false);
    expect(canManageDatabaseSettings("admin")).toBe(true);
    expect(canManageDatabaseSettings("owner")).toBe(true);
  });
});

describe("database URL masking for settings", () => {
  it("never includes the password", () => {
    const masked = maskDatabaseUrl("postgres://gitzmo:super-secret@db.example.com:5432/gitzmo");
    expect(masked.masked).toBe("postgres://***@db.example.com/gitzmo");
    expect(masked.masked.includes("super-secret")).toBe(false);
  });

  it("rejects invalid URLs used by the settings form", () => {
    expect(validateDatabaseUrlFormat("").ok).toBe(false);
    expect(validateDatabaseUrlFormat("postgres://u:p@host/db").ok).toBe(true);
  });
});

describe("manualDatabaseUrlCommand", () => {
  it("points operators at the CLI and avoids em dashes", () => {
    const text = manualDatabaseUrlCommand();
    expect(text.includes("\u2014")).toBe(false);
    expect(text).toMatch(/pnpm gitzmo setup --db=external/);
  });
});
