import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import * as p from "@clack/prompts";
import {
  addComposeProfile,
  generatePostgresPassword,
  maskDatabaseUrl,
  removeComposeProfile,
  validateDatabaseUrlFormat,
} from "@gitzmo/config/database-url";
import pc from "picocolors";
import { testDatabaseConnection } from "./connection";
import {
  envPathForRoot,
  readEnvFile,
  readEnvValue,
  upsertEnvValues,
  writeEnvFileAtomic,
} from "./env-file";
import { migrateBundledEnvContents } from "./migrate-env";
import { generateAuthSecret, generateKek } from "./secrets";

export type DbMode = "bundled" | "external";

export type SetupArgs = {
  db?: DbMode;
  databaseUrl?: string;
  yes: boolean;
  start: boolean;
  help: boolean;
  rootDir?: string;
  /** Skip writing unrelated secrets when .env already exists. */
  reinstall: boolean;
};

export function parseSetupArgs(argv: string[]): SetupArgs {
  const args: SetupArgs = { yes: false, start: true, help: false, reinstall: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--yes" || arg === "-y") args.yes = true;
    else if (arg === "--no-start") args.start = false;
    else if (arg === "--reinstall") args.reinstall = true;
    else if (arg === "--db") {
      args.db = parseDbMode(argv[i + 1]);
      i += 1;
    } else if (arg?.startsWith("--db=")) {
      args.db = parseDbMode(arg.slice("--db=".length));
    } else if (arg === "--database-url") {
      args.databaseUrl = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--database-url=")) {
      args.databaseUrl = arg.slice("--database-url=".length);
    } else if (arg === "--root") {
      args.rootDir = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--root=")) {
      args.rootDir = arg.slice("--root=".length);
    }
  }
  return args;
}

function parseDbMode(value: string | undefined): DbMode {
  if (value === "bundled" || value === "external") return value;
  throw new Error(`Invalid --db value '${value ?? ""}' (expected bundled or external)`);
}

export function printSetupHelp() {
  console.log(`
${pc.bold("gitzmo setup")} - configure self-host .env and optional Compose start

Usage:
  pnpm gitzmo setup
  pnpm gitzmo setup --db=bundled
  pnpm gitzmo setup --db=external --database-url=postgres://...
  pnpm gitzmo setup --db=bundled --no-start -y

Options:
  --db=bundled|external   Database mode (non-interactive)
  --database-url <url>    Required with --db=external
  --no-start              Write .env only; do not run docker compose
  --reinstall             Used after reset; regenerate secrets
  -y, --yes               Skip confirmations
  --root <dir>            Repository root
  -h, --help              Show this help
`);
}

export type SetupPlan = {
  mode: DbMode;
  replacements: Record<string, string>;
  composeProfiles: string;
  /** Safe summary for logs/UI (never includes passwords). */
  summary: string[];
};

export function buildBundledSetupPlan(
  existingContents: string,
  options?: { forceNewPassword?: boolean },
): SetupPlan {
  const existingPassword = readEnvValue(existingContents, "POSTGRES_PASSWORD")?.trim();
  // Keep the existing password unless the volume is being wiped (reset --reinstall)
  // or the operator explicitly rotates via rotate-db-password.
  const password =
    options?.forceNewPassword || !existingPassword ? generatePostgresPassword() : existingPassword;
  const existingProfiles = readEnvValue(existingContents, "COMPOSE_PROFILES");
  const composeProfiles = addComposeProfile(existingProfiles, "with-postgres");
  const replacements: Record<string, string> = {
    POSTGRES_USER: readEnvValue(existingContents, "POSTGRES_USER") || "gitzmo",
    POSTGRES_PASSWORD: password,
    POSTGRES_DB: readEnvValue(existingContents, "POSTGRES_DB") || "gitzmo",
    // Leave empty so the entrypoint derives the URL from POSTGRES_*.
    DATABASE_URL: "",
    COMPOSE_PROFILES: composeProfiles,
    GITZMO_SELF_HOST: "1",
  };
  return {
    mode: "bundled",
    replacements,
    composeProfiles,
    summary: [
      "Database: bundled Postgres (with-postgres profile)",
      existingPassword && !options?.forceNewPassword
        ? "POSTGRES_PASSWORD: kept existing value (volume data stays reachable)"
        : "POSTGRES_PASSWORD: generated a new strong value",
      "DATABASE_URL: derived at runtime from POSTGRES_* (left empty in .env)",
      `COMPOSE_PROFILES: ${composeProfiles}`,
    ],
  };
}

export function buildExternalSetupPlan(existingContents: string, databaseUrl: string): SetupPlan {
  const format = validateDatabaseUrlFormat(databaseUrl);
  if (!format.ok) throw new Error(format.error);
  const existingProfiles = readEnvValue(existingContents, "COMPOSE_PROFILES");
  const composeProfiles = removeComposeProfile(existingProfiles, "with-postgres");
  const replacements: Record<string, string> = {
    DATABASE_URL: databaseUrl.trim(),
    COMPOSE_PROFILES: composeProfiles,
    GITZMO_SELF_HOST: "1",
  };
  const masked = maskDatabaseUrl(databaseUrl).masked;
  return {
    mode: "external",
    replacements,
    composeProfiles,
    summary: [
      "Database: existing / external Postgres",
      `DATABASE_URL: ${masked}`,
      `COMPOSE_PROFILES: ${composeProfiles || "(none)"}`,
    ],
  };
}

function ensureBaseSecrets(contents: string, force: boolean): Record<string, string> {
  const replacements: Record<string, string> = {};
  const auth = readEnvValue(contents, "BETTER_AUTH_SECRET");
  if (force || !auth?.trim() || auth.includes("replace-with")) {
    replacements.BETTER_AUTH_SECRET = generateAuthSecret();
  }
  const kek = readEnvValue(contents, "GITZMO_KEK");
  if (force || !kek?.trim()) {
    replacements.GITZMO_KEK = generateKek();
  }
  if (!readEnvValue(contents, "GITZMO_KEK_ID")?.trim()) {
    replacements.GITZMO_KEK_ID = "local-1";
  }
  if (!readEnvValue(contents, "BETTER_AUTH_URL")?.trim()) {
    replacements.BETTER_AUTH_URL = "http://localhost:3000";
  }
  if (!readEnvValue(contents, "APP_URL")?.trim()) {
    replacements.APP_URL = "http://localhost:3000";
  }
  if (!readEnvValue(contents, "API_URL")?.trim()) {
    replacements.API_URL = "http://localhost:8787";
  }
  if (!readEnvValue(contents, "EMAIL_PROVIDER")?.trim()) {
    replacements.EMAIL_PROVIDER = "console";
  }
  if (!readEnvValue(contents, "NODE_ENV")?.trim()) {
    replacements.NODE_ENV = "production";
  }
  return replacements;
}

export async function applySetupPlan(options: {
  rootDir: string;
  plan: SetupPlan;
  reinstall: boolean;
  start: boolean;
}): Promise<{ envPath: string }> {
  const envPath = envPathForRoot(options.rootDir);
  const existing = readEnvFile(envPath);
  const base = ensureBaseSecrets(existing, options.reinstall);
  const next = upsertEnvValues(existing || "# Gitzmo self-host environment\n", {
    ...base,
    ...options.plan.replacements,
  });
  writeEnvFileAtomic(envPath, next);
  return { envPath };
}

export function startCompose(rootDir: string, composeProfiles: string) {
  const args = ["compose"];
  if (composeProfiles.trim()) {
    // Prefer COMPOSE_PROFILES from .env; also pass --profile for clarity.
    for (const profile of composeProfiles
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)) {
      args.push("--profile", profile);
    }
  }
  args.push("up", "--build", "-d");
  const result = spawnSync("docker", args, {
    cwd: rootDir,
    stdio: "inherit",
    env: { ...process.env, COMPOSE_PROFILES: composeProfiles },
  });
  if (result.status !== 0) {
    throw new Error(`docker compose exited with code ${result.status ?? "unknown"}`);
  }
}

async function promptDatabaseUrl(): Promise<string> {
  for (;;) {
    const value = await p.password({
      message: "Paste DATABASE_URL (input is masked)",
      mask: "*",
      validate: (input) => {
        const format = validateDatabaseUrlFormat(input);
        return format.ok ? undefined : format.error;
      },
    });
    if (p.isCancel(value)) {
      p.cancel("Setup cancelled.");
      process.exit(0);
    }
    const url = String(value).trim();
    p.log.step(`Testing connection to ${maskDatabaseUrl(url).masked}...`);
    const tested = await testDatabaseConnection(url);
    if (tested.ok) {
      p.log.success("Connection ok (SELECT 1).");
      return url;
    }
    p.log.error(tested.error);
    p.log.message("Check the URL (including sslmode for Neon) and try again.");
  }
}

export async function runSetup(argv: string[], rootDir: string) {
  const args = parseSetupArgs(argv);
  if (args.help) {
    printSetupHelp();
    return;
  }

  if (!existsSync(path.join(rootDir, "docker-compose.yml"))) {
    throw new Error(`docker-compose.yml not found under ${rootDir}`);
  }

  p.intro(pc.bgCyan(pc.black(" gitzmo setup ")));
  p.log.message(`Repo: ${rootDir}`);

  const envPath = envPathForRoot(rootDir);
  let existing = readEnvFile(envPath);
  if (existsSync(envPath)) {
    p.log.message(`Using existing ${envPath}`);
    const migrated = migrateBundledEnvContents(existing);
    if (migrated.migratedPassword) {
      existing = migrated.contents;
      writeEnvFileAtomic(envPath, existing);
      p.log.success(
        "Migrated POSTGRES_PASSWORD from existing bundled DATABASE_URL (upgrade compatibility).",
      );
    }
  } else {
    p.log.message(`Will create ${envPath}`);
  }

  let mode = args.db;
  if (!mode) {
    if (!process.stdin.isTTY) {
      throw new Error(
        "Non-interactive terminal. Pass --db=bundled or --db=external --database-url=...",
      );
    }
    const choice = await p.select({
      message: "How should Gitzmo connect to Postgres?",
      options: [
        {
          value: "bundled" as const,
          label: "Create a bundled Postgres instance",
          hint: "Compose profile with-postgres; password generated into .env",
        },
        {
          value: "external" as const,
          label: "Connect to an existing database",
          hint: "Neon or other Postgres; paste DATABASE_URL",
        },
      ],
    });
    if (p.isCancel(choice)) {
      p.cancel("Setup cancelled.");
      process.exit(0);
    }
    mode = choice;
  }

  let plan: SetupPlan;
  if (mode === "bundled") {
    plan = buildBundledSetupPlan(existing, { forceNewPassword: args.reinstall });
  } else {
    let databaseUrl = args.databaseUrl?.trim();
    if (!databaseUrl) {
      if (!process.stdin.isTTY) {
        throw new Error("--database-url is required with --db=external in non-interactive mode");
      }
      databaseUrl = await promptDatabaseUrl();
    } else {
      const format = validateDatabaseUrlFormat(databaseUrl);
      if (!format.ok) throw new Error(format.error);
      p.log.step(`Testing connection to ${maskDatabaseUrl(databaseUrl).masked}...`);
      const tested = await testDatabaseConnection(databaseUrl);
      if (!tested.ok) throw new Error(tested.error);
      p.log.success("Connection ok (SELECT 1).");
    }
    plan = buildExternalSetupPlan(existing, databaseUrl);
  }

  for (const line of plan.summary) p.log.info(line);

  if (process.stdin.isTTY && !args.yes) {
    const ok = await p.confirm({
      message: args.start ? "Write .env and start Docker Compose?" : "Write .env?",
      initialValue: true,
    });
    if (p.isCancel(ok) || !ok) {
      p.cancel("No changes written.");
      process.exit(0);
    }
  }

  const applied = await applySetupPlan({
    rootDir,
    plan,
    reinstall: args.reinstall,
    start: args.start,
  });
  p.log.success(`Wrote ${applied.envPath} (secrets not printed).`);

  if (args.start) {
    const dockerOk = spawnSync("docker", ["compose", "version"], { encoding: "utf8" });
    if (dockerOk.status !== 0) {
      throw new Error("Docker Compose is required (docker compose).");
    }
    p.log.step("Starting Docker Compose...");
    startCompose(rootDir, plan.composeProfiles);
    p.outro(pc.green("Setup complete. Open http://localhost:3000"));
  } else {
    p.outro(
      pc.green(
        plan.mode === "bundled"
          ? "Setup complete. Start with: docker compose --profile with-postgres up --build -d"
          : "Setup complete. Start with: docker compose up --build -d",
      ),
    );
  }
}
