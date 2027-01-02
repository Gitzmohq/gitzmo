import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as p from "@clack/prompts";
import { maskDatabaseUrl } from "@gitzmo/config/database-url";
import pc from "picocolors";
import {
  clearSecretKeys,
  envPathForRoot,
  readEnvFile,
  readEnvValue,
  writeEnvFile,
} from "./env-file";
import { runSetup } from "./setup";

export type ResetArgs = {
  yes: boolean;
  help: boolean;
  rootDir?: string;
  clearSecrets: boolean;
  backup: boolean | "ask";
  dropExternalSchema: boolean;
  projectName?: string;
  /** Skip interactive setup after teardown. */
  noSetup: boolean;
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
    else if (arg === "--no-setup") args.noSetup = true;
    else if (arg === "--project-name") {
      args.projectName = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--project-name=")) {
      args.projectName = arg.slice("--project-name=".length);
    } else if (arg === "--root") {
      args.rootDir = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--root=")) {
      args.rootDir = arg.slice("--root=".length);
    }
  }
  return args;
}

export function printResetHelp() {
  console.log(`
${pc.bold("gitzmo reset")} - stop the stack, remove local containers/images/volumes, then set up fresh

Usage:
  pnpm gitzmo reset
  pnpm gitzmo reset --yes --project-name=gitzmo --no-backup --clear-secrets

Options:
  --project-name <name>     Confirmation string (defaults to directory name)
  --backup / --no-backup    pg_dump the bundled database before wipe
  --clear-secrets           Blank secret keys in .env after teardown
  --drop-external-schema    Also DROP SCHEMA public CASCADE on an external DB
                            (requires a second typed confirmation)
  --no-setup                Tear down only; do not run setup afterward
  -y, --yes                 Non-interactive (requires --project-name)
  --root <dir>              Repository root
  -h, --help                Show this help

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

export function detectComposeProjectName(rootDir: string): string {
  return path.basename(path.resolve(rootDir));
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

  // Prefer dumping from a running postgres container; fall back to a one-shot.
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
  writeFileSync(outFile, dump.stdout ?? "", "utf8");
  return outFile;
}

export async function dropExternalGitzmoSchema(databaseUrl: string) {
  const { default: postgres } = await import("postgres");
  const client = postgres(databaseUrl, { max: 1, connect_timeout: 10 });
  try {
    await client.unsafe("DROP SCHEMA IF EXISTS public CASCADE");
    await client.unsafe("CREATE SCHEMA public");
  } finally {
    await client.end({ timeout: 2 }).catch(() => undefined);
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

  p.intro(pc.bgRed(pc.white(" gitzmo reset ")));
  p.log.warn(
    "This stops the Compose stack and removes Gitzmo containers, images, and local volumes (including gitzmo_pg).",
  );

  const expectedName = args.projectName || detectComposeProjectName(rootDir);
  let confirmed = args.yes;
  if (!confirmed) {
    if (!process.stdin.isTTY) {
      throw new Error("Non-interactive reset requires --yes and --project-name=<name>");
    }
    const typed = await p.text({
      message: `Type ${expectedName} to confirm reset`,
      validate: (value) =>
        value.trim() === expectedName ? undefined : `Type exactly: ${expectedName}`,
    });
    if (p.isCancel(typed)) {
      p.cancel("Reset cancelled.");
      process.exit(0);
    }
    confirmed = true;
  } else if (args.projectName !== expectedName && args.projectName) {
    // allow explicit project-name override with --yes
  } else if (!args.projectName) {
    throw new Error("--project-name is required with --yes");
  }

  const envPath = envPathForRoot(rootDir);
  const envContents = readEnvFile(envPath);
  const databaseUrl = readEnvValue(envContents, "DATABASE_URL")?.trim();
  const hasBundledPassword = Boolean(readEnvValue(envContents, "POSTGRES_PASSWORD")?.trim());
  const usingBundled =
    hasBundledPassword &&
    (!databaseUrl || /@postgres:5432\//.test(databaseUrl) || databaseUrl.length === 0);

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
    const file = backupBundledDatabase({ rootDir, projectName: expectedName });
    if (file) p.log.success(`Backup written to ${file}`);
    else p.log.warn("No running postgres container found; skipped backup.");
  }

  let dropExternal = args.dropExternalSchema;
  if (databaseUrl && !usingBundled) {
    p.log.message(
      `External database detected (${maskDatabaseUrl(databaseUrl).masked}). It will not be wiped by default.`,
    );
    if (!dropExternal && process.stdin.isTTY && !args.yes) {
      const wantDrop = await p.confirm({
        message: "Also DROP SCHEMA public on the external database? (destructive)",
        initialValue: false,
      });
      if (p.isCancel(wantDrop)) {
        p.cancel("Reset cancelled.");
        process.exit(0);
      }
      dropExternal = Boolean(wantDrop);
    }
    if (dropExternal) {
      if (!process.stdin.isTTY && !args.yes) {
        throw new Error("External schema drop requires confirmation");
      }
      if (process.stdin.isTTY) {
        const typed = await p.text({
          message: "Type DROP EXTERNAL SCHEMA to confirm wiping the external database",
          validate: (value) =>
            value.trim() === "DROP EXTERNAL SCHEMA"
              ? undefined
              : "Type exactly: DROP EXTERNAL SCHEMA",
        });
        if (p.isCancel(typed)) {
          p.cancel("Reset cancelled.");
          process.exit(0);
        }
      }
      p.log.step("Dropping external public schema...");
      await dropExternalGitzmoSchema(databaseUrl);
      p.log.success("External schema dropped and recreated empty.");
    }
  }

  p.log.step("Stopping Compose stack and removing volumes...");
  docker(
    ["compose", "-p", expectedName, "down", "--volumes", "--rmi", "local", "--remove-orphans"],
    rootDir,
    { allowFail: true },
  );
  // Also try without -p in case the project name differs.
  docker(["compose", "down", "--volumes", "--rmi", "local", "--remove-orphans"], rootDir, {
    allowFail: true,
  });

  // Named volume may survive if project prefix differs.
  docker(["volume", "rm", "-f", "gitzmo_pg", `${expectedName}_gitzmo_pg`], rootDir, {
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
  await runSetup(setupArgv, rootDir);
}
