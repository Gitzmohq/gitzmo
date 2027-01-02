import { describe, expect, it } from "vitest";
import { readEnvValue } from "./env-file";
import { migrateBundledEnvContents } from "./migrate-env";

describe("migrateBundledEnvContents", () => {
  it("adds POSTGRES_PASSWORD from an old bundled DATABASE_URL", () => {
    const input = "DATABASE_URL=postgres://gitzmo:gitzmo@postgres:5432/gitzmo\n";
    const { contents, migratedPassword } = migrateBundledEnvContents(input);
    expect(migratedPassword).toBe(true);
    expect(readEnvValue(contents, "POSTGRES_PASSWORD")).toBe("gitzmo");
  });

  it("is a no-op when password already exists", () => {
    const input =
      "DATABASE_URL=postgres://gitzmo:gitzmo@postgres:5432/gitzmo\nPOSTGRES_PASSWORD=keep\n";
    const { contents, migratedPassword } = migrateBundledEnvContents(input);
    expect(migratedPassword).toBe(false);
    expect(readEnvValue(contents, "POSTGRES_PASSWORD")).toBe("keep");
  });
});
