import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readEnvValue } from "./env-file";
import {
  applySetupPlan,
  buildBundledSetupPlan,
  buildExternalSetupPlan,
  parseSetupArgs,
} from "./setup";

describe("parseSetupArgs", () => {
  it("parses non-interactive database flags", () => {
    expect(
      parseSetupArgs([
        "--db=external",
        "--database-url=postgres://u:p@host/db",
        "--no-start",
        "-y",
      ]),
    ).toMatchObject({
      db: "external",
      databaseUrl: "postgres://u:p@host/db",
      start: false,
      yes: true,
    });
    expect(parseSetupArgs(["--db", "bundled"])).toMatchObject({ db: "bundled" });
  });

  it("rejects invalid --db values", () => {
    expect(() => parseSetupArgs(["--db=sqlite"])).toThrow(/bundled or external/);
  });
});

describe("setup plans", () => {
  it("creates bundled credentials and enables with-postgres without hardcoding a password", () => {
    const plan = buildBundledSetupPlan("COMPOSE_PROFILES=with-updater\n");
    expect(plan.mode).toBe("bundled");
    expect(plan.replacements.DATABASE_URL).toBe("");
    const password = plan.replacements.POSTGRES_PASSWORD ?? "";
    expect(password.length).toBeGreaterThan(16);
    expect(password).not.toBe("gitzmo");
    expect(plan.composeProfiles).toBe("with-updater,with-postgres");
    expect(plan.replacements.GITZMO_SELF_HOST).toBe("1");
    expect(plan.summary.join("\n")).not.toContain(password);
  });

  it("keeps an existing POSTGRES_PASSWORD unless forceNewPassword", () => {
    const kept = buildBundledSetupPlan("POSTGRES_PASSWORD=existing-secret-value\n");
    expect(kept.replacements.POSTGRES_PASSWORD).toBe("existing-secret-value");
    const forced = buildBundledSetupPlan("POSTGRES_PASSWORD=existing-secret-value\n", {
      forceNewPassword: true,
    });
    expect(forced.replacements.POSTGRES_PASSWORD).not.toBe("existing-secret-value");
  });

  it("writes an external URL and removes with-postgres from profiles", () => {
    const plan = buildExternalSetupPlan(
      "COMPOSE_PROFILES=with-postgres,with-updater\n",
      "postgres://app:secret@ep-x.neon.tech/neondb?sslmode=require",
    );
    expect(plan.mode).toBe("external");
    expect(plan.replacements.DATABASE_URL).toContain("neon.tech");
    expect(plan.composeProfiles).toBe("with-updater");
    expect(plan.summary.join("\n")).not.toContain("secret");
  });
});

describe("applySetupPlan", () => {
  it("writes .env for bundled mode without embedding DATABASE_URL password", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gitzmo-setup-"));
    writeFileSync(path.join(dir, "docker-compose.yml"), "services: {}\n");
    const plan = buildBundledSetupPlan("");
    const { envPath } = await applySetupPlan({
      rootDir: dir,
      plan,
      reinstall: true,
      start: false,
    });
    const contents = readFileSync(envPath, "utf8");
    expect(readEnvValue(contents, "POSTGRES_PASSWORD")).toBe(plan.replacements.POSTGRES_PASSWORD);
    expect(readEnvValue(contents, "DATABASE_URL")).toBe("");
    expect(readEnvValue(contents, "COMPOSE_PROFILES")).toContain("with-postgres");
    expect(readEnvValue(contents, "BETTER_AUTH_SECRET")?.length).toBeGreaterThan(16);
  });
});
