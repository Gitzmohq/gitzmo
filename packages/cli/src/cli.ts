#!/usr/bin/env node
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pc from "picocolors";
import { migrateBundledEnvFile } from "./migrate-env";
import { printResetHelp, runReset } from "./reset";
import { printRotatePasswordHelp, runRotatePassword } from "./rotate-password";
import { printSetupHelp, runSetup } from "./setup";

function printHelp() {
  console.log(`
${pc.bold("gitzmo")} - self-host setup and maintenance

Commands:
  setup                 Configure database + .env, optionally start Compose
  reset                 Wipe local Compose resources and set up fresh
  migrate-env           Derive POSTGRES_PASSWORD from an old bundled DATABASE_URL
  rotate-db-password    Rotate the bundled Postgres password safely

  features              Optional modules (alias: pnpm features)

Usage:
  pnpm gitzmo setup
  pnpm gitzmo setup --db=bundled -y
  pnpm gitzmo setup --db=external --database-url=postgres://...
  pnpm gitzmo reset
  pnpm gitzmo reset --yes --project-name=gitzmo --db=bundled --no-backup
  pnpm gitzmo migrate-env
  pnpm gitzmo rotate-db-password -y

Run a command with --help for details.
`);
}

function findRepoRoot(startDir: string): string {
  let dir = path.resolve(startDir);
  for (;;) {
    if (
      existsSync(path.join(dir, "package.json")) &&
      existsSync(path.join(dir, "pnpm-workspace.yaml"))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return path.resolve(startDir);
    dir = parent;
  }
}

function resolveRoot(argv: string[]): { rootDir: string; rest: string[] } {
  const rest: string[] = [];
  let rootDir: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--root") {
      rootDir = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--root=")) {
      rootDir = arg.slice("--root=".length);
    } else if (arg) {
      rest.push(arg);
    }
  }
  if (rootDir) return { rootDir: path.resolve(rootDir), rest };
  const here = path.dirname(fileURLToPath(import.meta.url));
  return { rootDir: findRepoRoot(path.resolve(here, "../../..")), rest };
}

async function runFeaturesPassthrough(argv: string[]) {
  const { spawnSync } = await import("node:child_process");
  const result = spawnSync(
    "pnpm",
    [
      "--filter",
      "@gitzmo/features",
      "exec",
      "node",
      "--import",
      "tsx",
      "src/cli.ts",
      "--",
      ...argv,
    ],
    { stdio: "inherit" },
  );
  process.exit(result.status ?? 1);
}

export async function runCli(argv = process.argv.slice(2)) {
  // pnpm exec may forward a literal "--" separator.
  const cleaned = argv.filter((arg) => arg !== "--");
  if (cleaned.length === 0 || cleaned[0] === "--help" || cleaned[0] === "-h") {
    printHelp();
    return;
  }

  const command = cleaned[0];
  const { rootDir, rest } = resolveRoot(cleaned.slice(1));

  if (command === "setup") {
    if (rest.includes("--help") || rest.includes("-h")) {
      printSetupHelp();
      return;
    }
    await runSetup(rest, rootDir);
    return;
  }

  if (command === "reset" || command === "reinstall") {
    if (rest.includes("--help") || rest.includes("-h")) {
      printResetHelp();
      return;
    }
    await runReset(rest, rootDir);
    return;
  }

  if (command === "migrate-env") {
    if (rest.includes("--help") || rest.includes("-h")) {
      console.log(`
${pc.bold("gitzmo migrate-env")} - upgrade helper for old bundled installs

Adds POSTGRES_PASSWORD from DATABASE_URL when the URL points at the bundled
postgres host and POSTGRES_PASSWORD is missing. Safe to re-run.
`);
      return;
    }
    const result = migrateBundledEnvFile(rootDir);
    if (result.migratedPassword) {
      console.log(`Updated ${result.envPath}: added POSTGRES_PASSWORD from bundled DATABASE_URL.`);
    } else {
      console.log(`No migration needed for ${result.envPath}.`);
    }
    return;
  }

  if (command === "rotate-db-password") {
    if (rest.includes("--help") || rest.includes("-h")) {
      printRotatePasswordHelp();
      return;
    }
    await runRotatePassword(rest, rootDir);
    return;
  }

  if (command === "features") {
    await runFeaturesPassthrough(rest);
    return;
  }

  console.error(
    `Unknown command '${command}'. Try: gitzmo setup | reset | migrate-env | rotate-db-password`,
  );
  printHelp();
  process.exit(1);
}

const entry = process.argv[1] ? path.resolve(process.argv[1]) : "";
const self = fileURLToPath(import.meta.url);
if (
  entry === self ||
  entry.endsWith(`${path.sep}cli.ts`) ||
  entry.includes(`${path.sep}@gitzmo${path.sep}cli`) ||
  entry.includes("gitzmo")
) {
  // Avoid double-running when imported from tests via path match on "gitzmo".
  const invokedAsCli =
    entry === self ||
    /[/\\]packages[/\\]cli[/\\]src[/\\]cli\.ts$/.test(entry) ||
    process.argv[1]?.includes("@gitzmo/cli");
  if (invokedAsCli) {
    runCli().catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
  }
}
