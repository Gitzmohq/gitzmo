import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import * as p from "@clack/prompts";
import {
  buildBundledDatabaseUrl,
  generatePostgresPassword,
  isBundledPostgresHost,
} from "@gitzmo/config/database-url";
import pc from "picocolors";
import {
  envPathForRoot,
  readEnvFile,
  readEnvValue,
  upsertEnvValues,
  writeEnvFileAtomic,
} from "./env-file";
import { resolveActualComposeProjectName } from "./reset";

/** True when .env points at a non-bundled (external) database. */
export function isExternalDatabaseEnv(contents: string): boolean {
  const databaseUrl = readEnvValue(contents, "DATABASE_URL")?.trim();
  if (!databaseUrl) return false;
  try {
    const host = new URL(databaseUrl).hostname;
    return Boolean(host) && !isBundledPostgresHost(host);
  } catch {
    return false;
  }
}

export type RotatePasswordArgs = {
  yes: boolean;
  help: boolean;
  rootDir?: string;
  start: boolean;
};

export function parseRotatePasswordArgs(argv: string[]): RotatePasswordArgs {
  const args: RotatePasswordArgs = { yes: false, help: false, start: true };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--yes" || arg === "-y") args.yes = true;
    else if (arg === "--no-start") args.start = false;
    else if (arg === "--root") {
      args.rootDir = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--root=")) {
      args.rootDir = arg.slice("--root=".length);
    }
  }
  return args;
}

export function printRotatePasswordHelp() {
  console.log(`
${pc.bold("gitzmo rotate-db-password")} - rotate the bundled Postgres password safely

Usage:
  pnpm gitzmo rotate-db-password
  pnpm gitzmo rotate-db-password -y

Steps:
  1. ALTER USER in the running postgres container
  2. Update POSTGRES_PASSWORD (and clear derived DATABASE_URL) in .env
  3. Restart Compose services so apps pick up the new password

Options:
  -y, --yes       Non-interactive
  --no-start      Write .env only; do not restart Compose
  --root <dir>    Repository root
  -h, --help      Show this help
`);
}

function docker(args: string[], rootDir: string) {
  const result = spawnSync("docker", args, {
    cwd: rootDir,
    stdio: "inherit",
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`docker ${args.join(" ")} exited with code ${result.status ?? "unknown"}`);
  }
  return result;
}

export async function runRotatePassword(argv: string[], rootDir: string) {
  const args = parseRotatePasswordArgs(argv);
  if (args.help) {
    printRotatePasswordHelp();
    return;
  }

  if (!existsSync(path.join(rootDir, "docker-compose.yml"))) {
    throw new Error(`docker-compose.yml not found under ${rootDir}`);
  }

  p.intro(pc.bgYellow(pc.black(" gitzmo rotate-db-password ")));

  const envPath = envPathForRoot(rootDir);
  const existing = readEnvFile(envPath);
  if (isExternalDatabaseEnv(existing)) {
    throw new Error(
      "DATABASE_URL points at an external host, not the bundled postgres service. Refusing to rotate the bundled password or clear DATABASE_URL. Use your external provider to rotate credentials, then update DATABASE_URL.",
    );
  }
  const user = readEnvValue(existing, "POSTGRES_USER")?.trim() || "gitzmo";
  const database = readEnvValue(existing, "POSTGRES_DB")?.trim() || "gitzmo";
  const oldPassword = readEnvValue(existing, "POSTGRES_PASSWORD")?.trim();
  if (!oldPassword) {
    throw new Error(
      "POSTGRES_PASSWORD is missing. Run pnpm gitzmo migrate-env first if this is an upgraded install.",
    );
  }

  if (process.stdin.isTTY && !args.yes) {
    const ok = await p.confirm({
      message: "Rotate the bundled Postgres password, update .env, and restart services?",
      initialValue: false,
    });
    if (p.isCancel(ok) || !ok) {
      p.cancel("No changes made.");
      process.exit(0);
    }
  } else if (!args.yes) {
    throw new Error("Non-interactive rotate requires --yes");
  }

  const newPassword = generatePostgresPassword();
  const projectName = resolveActualComposeProjectName(rootDir, existing);

  p.log.step("Altering Postgres role password...");
  const ps = spawnSync("docker", ["compose", "-p", projectName, "ps", "-q", "postgres"], {
    cwd: rootDir,
    encoding: "utf8",
  });
  const containerId = ps.stdout?.trim();
  if (!containerId) {
    throw new Error(
      `No running postgres container for project ${projectName}. Start the stack first.`,
    );
  }

  // Escape single quotes for SQL literal.
  const sqlPassword = newPassword.replace(/'/g, "''");
  const alter = spawnSync(
    "docker",
    [
      "exec",
      containerId,
      "psql",
      "-U",
      user,
      "-d",
      database,
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `ALTER USER "${user.replace(/"/g, '""')}" WITH PASSWORD '${sqlPassword}'`,
    ],
    { cwd: rootDir, encoding: "utf8" },
  );
  if (alter.status !== 0) {
    throw new Error(`ALTER USER failed: ${alter.stderr || alter.stdout || "unknown error"}`);
  }
  p.log.success("Postgres role password updated.");

  // Keep DATABASE_URL empty so entrypoint derives from POSTGRES_*.
  const next = upsertEnvValues(existing, {
    POSTGRES_PASSWORD: newPassword,
    DATABASE_URL: "",
  });
  writeEnvFileAtomic(envPath, next);
  p.log.success(`Updated ${envPath} (secrets not printed).`);

  // Sanity: derived URL shape is valid.
  buildBundledDatabaseUrl({ user, password: newPassword, database });

  if (args.start) {
    p.log.step("Restarting Compose services...");
    const profiles = readEnvValue(next, "COMPOSE_PROFILES") || "with-postgres";
    const composeArgs = ["compose", "-p", projectName];
    for (const profile of profiles
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)) {
      composeArgs.push("--profile", profile);
    }
    composeArgs.push("up", "-d", "--force-recreate", "migrate", "web", "api", "worker");
    docker(composeArgs, rootDir);
    p.outro(pc.green("Password rotated and services restarted."));
  } else {
    p.outro(pc.green("Password rotated in Postgres and .env. Restart services when ready."));
  }
}
