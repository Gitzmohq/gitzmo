import { describe, expect, it } from "vitest";
import { buildExternalDropStatements } from "./drop-external";

describe("buildExternalDropStatements", () => {
  it("drops public Gitzmo tables and drizzle.__drizzle_migrations", () => {
    const statements = buildExternalDropStatements();
    expect(statements.some((s) => s.includes('"user"'))).toBe(true);
    expect(statements).toContain(`DROP TABLE IF EXISTS "drizzle"."__drizzle_migrations" CASCADE`);
    expect(statements).toContain(`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    expect(
      statements.every((s) => !s.includes('DROP TABLE IF EXISTS "__drizzle_migrations"')),
    ).toBe(true);
  });
});
