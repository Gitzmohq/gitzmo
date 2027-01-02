import { describe, expect, it } from "vitest";
import {
  assertProjectNameMatches,
  databaseNameFromUrl,
  detectComposeProjectName,
  parseResetArgs,
  resolveActualComposeProjectName,
} from "./reset";

describe("parseResetArgs", () => {
  it("parses db and confirm-drop-external flags", () => {
    expect(
      parseResetArgs([
        "--yes",
        "--project-name=gitzmo",
        "--db=bundled",
        "--drop-external-schema",
        "--confirm-drop-external=neondb",
      ]),
    ).toMatchObject({
      yes: true,
      projectName: "gitzmo",
      db: "bundled",
      dropExternalSchema: true,
      confirmDropExternal: "neondb",
    });
  });
});

describe("project name matching", () => {
  it("detects basename as default project", () => {
    expect(detectComposeProjectName("/tmp/my-checkout")).toBe("my-checkout");
  });

  it("prefers COMPOSE_PROJECT_NAME from env contents", () => {
    const previous = process.env.COMPOSE_PROJECT_NAME;
    delete process.env.COMPOSE_PROJECT_NAME;
    try {
      const name = resolveActualComposeProjectName(
        "/tmp/ignored-name",
        "COMPOSE_PROJECT_NAME=prod\n",
      );
      expect(name).toBe("prod");
    } finally {
      if (previous === undefined) delete process.env.COMPOSE_PROJECT_NAME;
      else process.env.COMPOSE_PROJECT_NAME = previous;
    }
  });

  it("refuses a mismatched --project-name", () => {
    expect(() => assertProjectNameMatches("gitzmo", "other")).toThrow(/does not match/);
    expect(assertProjectNameMatches("gitzmo", "gitzmo")).toBe("gitzmo");
  });
});

describe("databaseNameFromUrl", () => {
  it("reads the path database name", () => {
    expect(databaseNameFromUrl("postgres://u:p@h/neondb?sslmode=require")).toBe("neondb");
  });
});
