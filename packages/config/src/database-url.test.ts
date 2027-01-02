import { describe, expect, it } from "vitest";
import {
  addComposeProfile,
  buildBundledDatabaseUrl,
  deriveMissingBundledPostgresPassword,
  encodeDatabasePassword,
  generatePostgresPassword,
  maskDatabaseUrl,
  removeComposeProfile,
  resolveDatabaseUrl,
  validateDatabaseUrlFormat,
} from "./database-url";

describe("encodeDatabasePassword / buildBundledDatabaseUrl", () => {
  it("URL-encodes special characters in the password", () => {
    expect(encodeDatabasePassword("p@ss/w:rd#1")).toBe("p%40ss%2Fw%3Ard%231");
    expect(
      buildBundledDatabaseUrl({
        user: "gitzmo",
        password: "p@ss/w:rd#1",
        database: "gitzmo",
      }),
    ).toBe("postgres://gitzmo:p%40ss%2Fw%3Ard%231@postgres:5432/gitzmo");
  });

  it("uses defaults for user, db, host, and port", () => {
    expect(
      buildBundledDatabaseUrl({
        user: "",
        password: "secret",
        database: "",
      }),
    ).toBe("postgres://gitzmo:secret@postgres:5432/gitzmo");
  });

  it("rejects an empty password", () => {
    expect(() =>
      buildBundledDatabaseUrl({
        user: "gitzmo",
        password: "",
        database: "gitzmo",
      }),
    ).toThrow(/POSTGRES_PASSWORD/);
  });
});

describe("resolveDatabaseUrl", () => {
  it("prefers an explicit DATABASE_URL", () => {
    expect(
      resolveDatabaseUrl({
        DATABASE_URL: "postgres://app:x@neon.example/db?sslmode=require",
        POSTGRES_PASSWORD: "ignored",
      }),
    ).toBe("postgres://app:x@neon.example/db?sslmode=require");
  });

  it("derives from POSTGRES_* when DATABASE_URL is empty", () => {
    expect(
      resolveDatabaseUrl({
        DATABASE_URL: "",
        POSTGRES_USER: "gitzmo",
        POSTGRES_PASSWORD: "s3cret+",
        POSTGRES_DB: "gitzmo",
      }),
    ).toBe("postgres://gitzmo:s3cret%2B@postgres:5432/gitzmo");
  });

  it("returns undefined when neither URL nor password is set", () => {
    expect(resolveDatabaseUrl({})).toBeUndefined();
  });
});

describe("maskDatabaseUrl", () => {
  it("shows host and database and never the password", () => {
    const masked = maskDatabaseUrl("postgres://gitzmo:super-secret@db.example.com:5432/gitzmo");
    expect(masked.masked).toBe("postgres://***@db.example.com/gitzmo");
    expect(masked.host).toBe("db.example.com");
    expect(masked.database).toBe("gitzmo");
    expect(masked.masked.includes("super-secret")).toBe(false);
  });

  it("includes non-default ports", () => {
    expect(maskDatabaseUrl("postgresql://u:p@localhost:6543/app").masked).toBe(
      "postgresql://***@localhost:6543/app",
    );
  });
});

describe("validateDatabaseUrlFormat", () => {
  it("accepts postgres URLs with a database name", () => {
    expect(validateDatabaseUrlFormat("postgres://u:p@host/db")).toEqual({ ok: true });
    expect(
      validateDatabaseUrlFormat(
        "postgresql://u:p@ep-x.us-east-2.aws.neon.tech/neondb?sslmode=require",
      ),
    ).toEqual({ ok: true });
  });

  it("rejects missing scheme, host, or database", () => {
    expect(validateDatabaseUrlFormat("").ok).toBe(false);
    expect(validateDatabaseUrlFormat("mysql://u:p@h/db").ok).toBe(false);
    expect(validateDatabaseUrlFormat("postgres://u:p@/db").ok).toBe(false);
    expect(validateDatabaseUrlFormat("postgres://u:p@host").ok).toBe(false);
  });

  it("rejects control characters including newlines", () => {
    expect(validateDatabaseUrlFormat("postgres://u:p@host/db\nEVIL=1").ok).toBe(false);
    expect(validateDatabaseUrlFormat("postgres://u:p@host/db\r").ok).toBe(false);
  });
});

describe("encode user and database in bundled URL", () => {
  it("URL-encodes user and database names", () => {
    expect(
      buildBundledDatabaseUrl({
        user: "git@zmo",
        password: "x",
        database: "db/name",
      }),
    ).toBe("postgres://git%40zmo:x@postgres:5432/db%2Fname");
  });
});

describe("deriveMissingBundledPostgresPassword", () => {
  it("pulls the password from an old bundled DATABASE_URL", () => {
    expect(
      deriveMissingBundledPostgresPassword({
        DATABASE_URL: "postgres://gitzmo:gitzmo@postgres:5432/gitzmo",
      }),
    ).toBe("gitzmo");
    expect(
      deriveMissingBundledPostgresPassword({
        DATABASE_URL: "postgres://gitzmo:gitzmo@postgres:5432/gitzmo",
        POSTGRES_PASSWORD: "already",
      }),
    ).toBeUndefined();
    expect(
      deriveMissingBundledPostgresPassword({
        DATABASE_URL: "postgres://u:p@neon.example/db",
      }),
    ).toBeUndefined();
  });
});

describe("generatePostgresPassword", () => {
  it("returns a non-empty URL-safe string", () => {
    const password = generatePostgresPassword();
    expect(password.length).toBeGreaterThan(16);
    expect(password).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe("compose profile helpers", () => {
  it("adds and removes profiles without losing others", () => {
    expect(addComposeProfile("with-updater", "with-postgres")).toBe("with-updater,with-postgres");
    expect(addComposeProfile("with-postgres", "with-postgres")).toBe("with-postgres");
    expect(removeComposeProfile("with-updater,with-postgres", "with-postgres")).toBe(
      "with-updater",
    );
  });
});
