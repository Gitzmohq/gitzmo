import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readEnvValue, upsertEnvValues, writeEnvFile, writeEnvFileAtomic } from "./env-file";

describe("upsertEnvValues", () => {
  it("quotes values and rejects control characters", () => {
    const out = upsertEnvValues("FOO=1\n", {
      DATABASE_URL: "postgres://u:p@h/db",
      TOKEN: "ab$cd",
    });
    expect(out).toContain('DATABASE_URL="postgres://u:p@h/db"');
    expect(out).toContain('TOKEN="ab\\$cd"');
    expect(readEnvValue(out, "TOKEN")).toBe("ab$cd");
    expect(() => upsertEnvValues("", { DATABASE_URL: "postgres://u:p@h/db\nEVIL=1" })).toThrow(
      /control characters/,
    );
  });
});

describe("writeEnvFile modes", () => {
  it("writes mode 0600 and atomic replace", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gitzmo-env-"));
    const envPath = path.join(dir, ".env");
    writeEnvFile(envPath, "A=1\n");
    expect((statSync(envPath).mode & 0o777) === 0o600 || process.platform === "win32").toBe(true);
    writeEnvFileAtomic(envPath, 'B="2"\n');
    expect(readFileSync(envPath, "utf8")).toBe('B="2"\n');
  });
});
