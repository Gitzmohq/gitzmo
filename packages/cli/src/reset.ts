import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as p from "@clack/prompts";
import { maskDatabaseUrl } from "@gitzmo/config/database-url";
import pc from "picocolors";
import { dropExternalGitzmoSchema } from "./drop-external";
import {
  clearSecretKeys,
  envPathForRoot,
  readEnvFile,
  readEnvValue,
  writeEnvFile,
} from "./env-file";
import { GITZMO_PUBLIC_TABLES } from "./gitzmo-tables";
import { type DbMode, runSetup } from "./setup";

export { dropExternalGitzmoSchema } from "./drop-external";

export type ResetArgs = {
  yes: boolean;
  help: boolean;
  rootDir?: string;
  clearSecrets: boolean;
  backup: boolean | "ask";
  dropExternalSchema: boolean;
  /** Required with --drop-external-schema when non-interactive; must match the DB name. */
  confirmDropExternal?: string;
  projectName?: string;
  /** Skip interactive setup after teardown. */
  noSetup: boolean;
  /** Passed through to setup after teardown (required with --yes unless --no-setup). */
  db?: DbMode;
  databaseUrl?: string;
};

export function parseResetArgs(argv: string[]): ResetArgs {
  const args: ResetArgs = {
    yes: false,
    help: false,
    clearSecrets: false,
    backup: "ask",
    dropExternalSchema: false,
    noSetup: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--yes" || arg === "-y") args.yes = true;
    else if (arg === "--clear-secrets") args.clearSecrets = true;
    else if (arg === "--backup") args.backup = true;
    else if (arg === "--no-backup") args.backup = false;
    else if (arg === "--drop-external-schema") args.dropExternalSchema = true;
    else if (arg === "--confirm-drop-external") {
      args.confirmDropExternal = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--confirm-drop-external=")) {
      args.confirmDropExternal = arg.slice("--confirm-drop-external=".length);
    } else if (arg === "--no-setup") args.noSetup = true;
    else if (arg === "--project-name") {
      args.projectName = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--project-name=")) {
      args.projectName = arg.slice("--project-name=".length);
    } else if (arg === "--db") {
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

export function printResetHelp() {
  console.log(`
${pc.bold("gitzmo reset")} - stop the stack, remove local containers/images/volumes, then set up fresh

Usage:
  pnpm gitzmo reset
  pnpm gitzmo reset --yes --project-name=gitzmo --db=bundled --no-backup --clear-secrets

Options:
  --project-name <name>              Must match the actual Compose project for this checkout
  --backup / --no-backup             pg_dump the bundled database before wipe
  --clear-secrets                    Blank secret keys in .env after teardown
  --drop-external-schema             Drop Gitzmo tables on an external DB (not the whole schema)
  --confirm-drop-external=<dbname>   Required with --drop-external-schema in non-interactive mode
  --db=bundled|external              Database mode for setup after teardown (required with --yes)
  --database-url <url>               Required with --db=external after teardown
  --no-setup                         Tear down only; do not run setup afterward
  -y, --yes                          Non-interactive (requires --project-name and usually --db)
  --root <dir>                       Repository root
  -h, --help                         Show this help

Bundled Postgres volume gitzmo_pg is removed. An external database is never wiped
unless you pass --drop-external-schema and confirm again.
`);
}

function docker(args: string[], rootDir: string, options?: { allowFail?: boolean }) {
  const result = spawnSync("docker", args, {
    cwd: rootDir,
    stdio: "inherit",
    encoding: "utf8",
  });
  if (!options?.allowFail && result.status !== 0) {
    throw new Error(`docker ${args.join(" ")} exited with code ${result.status ?? "unknown"}`);
  }
  return result;
}

/**
 * Normalize a Compose project name the way Compose does: lowercase, keep [a-z0-9_-] only.
 * @see https://github.com/docker/compose/blob/main/pkg/api/project.go NormalizeProjectName
 */
export function normalizeComposeProjectName(name: string): string {
  return name
    .toLowerCase()
    .split("")
    .filter((ch) => /[a-z0-9_-]/.test(ch))
    .join("");
}

/** Default Compose project name when COMPOSE_PROJECT_NAME is unset (directory basename). */
export function detectComposeProjectName(rootDir: string): string {
  return normalizeComposeProjectName(path.basename(path.resolve(rootDir)));
}

/**
 * Resolve the Compose project that belongs to this checkout.
 * Prefers COMPOSE_PROJECT_NAME (process env, then .env), then containers labeled with this
 * working directory, then the directory basename. Always Compose-normalized.
 */
export function resolveActualComposeProjectName(rootDir: string, envContents?: string): string {
  const fromProcess = process.env.COMPOSE_PROJECT_NAME?.trim();
  if (fromProcess) return normalizeComposeProjectName(fromProcess);

  const contents = envContents ?? readEnvFile(envPathForRoot(rootDir));
  const fromFile = readEnvValue(contents, "COMPOSE_PROJECT_NAME")?.trim();
  if (fromFile) return normalizeComposeProjectName(fromFile);

  const resolvedRoot = path.resolve(rootDir);
  const labeled = spawnSync(
    "docker",
    [
      "ps",
      "-a",
      "--filter",
      `label=com.docker.compose.project.working_dir=${resolvedRoot}`,
      "--format",
      '{{.Label "com.docker.compose.project"}}',
    ],
    { encoding: "utf8" },
  );
  if (labeled.status === 0) {
    const names = new Set(
      String(labeled.stdout || "")
        .split("\n")
        .map((line) => normalizeComposeProjectName(line.trim()))
        .filter(Boolean),
    );
    if (names.size === 1) {
      const [only] = [...names];
      if (only) return only;
    }
  }

  return detectComposeProjectName(rootDir);
}

/**
 * Ensure the typed / flagged project name matches the actual project for this checkout.
 */
export function assertProjectNameMatches(actual: string, provided: string | undefined): string {
  const name = provided?.trim() ? normalizeComposeProjectName(provided.trim()) : "";
  if (!name) {
    throw new Error(
      `--project-name is required and must match the Compose project for this checkout (${actual})`,
    );
  }
  if (name !== actual) {
    throw new Error(
      `--project-name=${name} does not match the Compose project for this checkout (${actual}). Refusing to tear down another project.`,
    );
  }
  return actual;
}

export function backupBundledDatabase(options: {
  rootDir: string;
  projectName: string;
  outDir?: string;
}): string | null {
  const outDir = options.outDir ?? path.join(options.rootDir, ".gitzmo-backups");
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(outDir, `gitzmo-pg-${stamp}.sql`);

  const ps = spawnSync("docker", ["compose", "-p", options.projectName, "ps", "-q", "postgres"], {
    cwd: options.rootDir,
    encoding: "utf8",
  });
  const containerId = ps.stdout?.trim();
  if (!containerId) {
    return null;
  }

  const dump = spawnSync(
    "docker",
    [
      "exec",
      containerId,
      "pg_dump",
      "-U",
      process.env.POSTGRES_USER || "gitzmo",
      "-d",
      process.env.POSTGRES_DB || "gitzmo",
    ],
    { cwd: options.rootDir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  if (dump.status !== 0) {
    throw new Error(`pg_dump failed: ${dump.stderr || dump.stdout || "unknown error"}`);
  }
  writeFileSync(outFile, dump.stdout ?? "", { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(outFile, 0o600);
  } catch {
    // Best-effort.
  }
  return outFile;
}

export function databaseNameFromUrl(databaseUrl: string): string | null {
  try {
    const parsed = new URL(databaseUrl.trim());
    const name = parsed.pathname.replace(/^\//, "");
    return name || null;
  } catch {
    return null;
  }
}

export async function runReset(argv: string[], rootDir: string) {
  const args = parseResetArgs(argv);
  if (args.help) {
    printResetHelp();
    return;
  }

  if (!existsSync(path.join(rootDir, "docker-compose.yml"))) {
    throw new Error(`docker-compose.yml not found under ${rootDir}`);
  }

  const envPath = envPathForRoot(rootDir);
  const envContents = readEnvFile(envPath);
  const actualProject = resolveActualComposeProjectName(rootDir, envContents);

  // Validate destructive flags BEFORE any teardown.
  if (args.yes) {
    assertProjectNameMatches(actualProject, args.projectName);
    if (!args.noSetup && !args.db) {
      throw new Error(
        "Non-interactive reset requires --db=bundled|external (or --no-setup) before teardown",
      );
    }
    if (!args.noSetup && args.db === "external" && !args.databaseUrl?.trim()) {
      throw new Error("--database-url is required with --db=external");
    }
  }

  const databaseUrl = readEnvValue(envContents, "DATABASE_URL")?.trim();
  const hasBundledPassword = Boolean(readEnvValue(envContents, "POSTGRES_PASSWORD")?.trim());
  const usingBundled =
    hasBundledPassword &&
    (!databaseUrl || /@postgres:5432\//.test(databaseUrl) || databaseUrl.length === 0);

  if (args.dropExternalSchema && databaseUrl && !usingBundled) {
    const dbName = databaseNameFromUrl(databaseUrl);
    if (!process.stdin.isTTY || args.yes) {
      if (!args.confirmDropExternal?.trim()) {
        throw new Error(
          "--confirm-drop-external=<dbname> is required for non-interactive external drops",
        );
      }
      if (!dbName || args.confirmDropExternal.trim() !== dbName) {
        throw new Error(
          `--confirm-drop-external must match the database name (${dbName ?? "unknown"})`,
        );
      }
    }
  }

  p.intro(pc.bgRed(pc.white(" gitzmo reset ")));
  p.log.warn(
    "This stops the Compose stack and removes Gitzmo containers, images, and local volumes (including gitzmo_pg).",
  );
  p.log.message(`Compose project for this checkout: ${actualProject}`);

  let confirmed = args.yes;
  if (!confirmed) {
    if (!process.stdin.isTTY) {
      throw new Error(
        "Non-interactive reset requires --yes and --project-name matching this checkout",
      );
    }
    const typed = await p.text({
      message: `Type ${actualProject} to confirm reset`,
      validate: (value) =>
        value.trim() === actualProject ? undefined : `Type exactly: ${actualProject}`,
    });
    if (p.isCancel(typed)) {
      p.cancel("Reset cancelled.");
      process.exit(0);
    }
    confirmed = true;
  }

  const projectName = assertProjectNameMatches(
    actualProject,
    args.yes ? args.projectName : actualProject,
  );

  let doBackup = args.backup === true;
  if (args.backup === "ask" && usingBundled && process.stdin.isTTY) {
    const wantBackup = await p.confirm({
      message: "Create a pg_dump backup of the bundled database first?",
      initialValue: true,
    });
    if (p.isCancel(wantBackup)) {
      p.cancel("Reset cancelled.");
      process.exit(0);
    }
    doBackup = Boolean(wantBackup);
  }

  if (doBackup && usingBundled) {
    p.log.step("Backing up bundled Postgres...");
    const file = backupBundledDatabase({ rootDir, projectName });
    if (file) p.log.success(`Backup written to ${file}`);
    else p.log.warn("No running postgres container found; skipped backup.");
  }

  let dropExternal = args.dropExternalSchema;
  if (databaseUrl && !usingBundled) {
    p.log.message(
      `External database detected (${maskDatabaseUrl(databaseUrl).masked}). It will not be wiped by default.`,
    );
    p.log.message(
      `Drop would remove Gitzmo tables only (${GITZMO_PUBLIC_TABLES.length} known tables), not the whole public schema.`,
    );
    if (!dropExternal && process.stdin.isTTY && !args.yes) {
      const wantDrop = await p.confirm({
        message: "Also drop Gitzmo tables on the external database? (destructive)",
        initialValue: false,
      });
      if (p.isCancel(wantDrop)) {
        p.cancel("Reset cancelled.");
        process.exit(0);
      }
      dropExternal = Boolean(wantDrop);
    }
    if (dropExternal) {
      const dbName = databaseNameFromUrl(databaseUrl);
      if (process.stdin.isTTY && !args.yes) {
        const typed = await p.text({
          message: `Type the database name (${dbName ?? "dbname"}) to confirm dropping Gitzmo tables`,
          validate: (value) =>
            dbName && value.trim() === dbName
              ? undefined
              : `Type exactly: ${dbName ?? "(database name from URL)"}`,
        });
        if (p.isCancel(typed)) {
          p.cancel("Reset cancelled.");
          process.exit(0);
        }
      }
      p.log.step("Dropping Gitzmo tables and drizzle migration history on external database...");
      const dropped = await dropExternalGitzmoSchema(databaseUrl);
      p.log.success(
        `Dropped ${dropped.length} objects (Gitzmo public tables + drizzle.__drizzle_migrations).`,
      );
    }
  }

  p.log.step("Stopping Compose stack and removing volumes...");
  docker(
    ["compose", "-p", projectName, "down", "--volumes", "--rmi", "local", "--remove-orphans"],
    rootDir,
    { allowFail: true },
  );

  // Only remove the project-prefixed volume for this checkout (never a bare gitzmo_pg).
  docker(["volume", "rm", "-f", `${projectName}_gitzmo_pg`], rootDir, {
    allowFail: true,
  });

  if (args.clearSecrets && existsSync(envPath)) {
    writeEnvFile(envPath, clearSecretKeys(envContents));
    p.log.success("Cleared secret keys in .env (values blanked).");
  }

  p.log.success("Local Gitzmo containers, images, and volumes removed.");

  if (args.noSetup) {
    p.outro(pc.yellow("Teardown complete. Run pnpm gitzmo setup when ready."));
    return;
  }

  p.log.step("Starting fresh setup...");
  const setupArgv = ["--reinstall", ...(args.yes ? ["-y"] : [])];
  if (args.db) setupArgv.push(`--db=${args.db}`);
  if (args.databaseUrl) setupArgv.push(`--database-url=${args.databaseUrl}`);
  await runSetup(setupArgv, rootDir);
}
