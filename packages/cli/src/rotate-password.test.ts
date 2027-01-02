import { describe, expect, it } from "vitest";
import { isExternalDatabaseEnv } from "./rotate-password";

describe("isExternalDatabaseEnv", () => {
  it("detects external hosts and allows bundled/empty", () => {
    expect(
      isExternalDatabaseEnv("DATABASE_URL=postgres://u:p@ep-x.neon.tech/neondb?sslmode=require\n"),
    ).toBe(true);
    expect(isExternalDatabaseEnv("DATABASE_URL=postgres://gitzmo:x@postgres:5432/gitzmo\n")).toBe(
      false,
    );
    expect(isExternalDatabaseEnv("DATABASE_URL=\nPOSTGRES_PASSWORD=x\n")).toBe(false);
  });
});
