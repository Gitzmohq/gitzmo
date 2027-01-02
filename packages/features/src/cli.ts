#!/usr/bin/env node
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as p from "@clack/prompts";
import pc from "picocolors";
import { applySelection } from "./codegen";
import { FEATURES_ENV_VAR, loadFeatures, parseFeatureList } from "./config";
import { availableFeatures, type FeatureId, getFeature } from "./manifest";
import { assertAvailable, resolveFeatures } from "./resolve";

type CliArgs = {
  features?: string;
  all: boolean;
  none: boolean;
  yes: boolean;
  help: boolean;
  rootDir?: string;
};

function printHelp() {
  console.log(`
${pc.bold("gitzmo features")} - choose optional installable modules

Usage:
  pnpm features
  pnpm gitzmo features
  pnpm features --features analytics,timeline
  pnpm features --all
  pnpm features --none

Options:
  --features <list>   Comma-separated feature ids (non-interactive)
  --all               Enable every available feature
  --none              Disable every optional feature
  -y, --yes           Skip confirmation when using flags
  --root <dir>        Repository root (defaults to monorepo root)
  -h, --help          Show this help

Self-host database setup uses a different command:
  pnpm gitzmo setup

Environment:
  ${FEATURES_ENV_VAR}   Overrides gitzmo.features.json when set (CI / Docker)

Interactive mode uses arrow keys to move, Space to toggle, Enter to confirm.
`);
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { all: false, none: false, yes: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    // `pnpm gitzmo features` / `pnpm features` may forward the subcommand name.
    if (arg === "features") continue;
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--all") args.all = true;
    else if (arg === "--none") args.none = true;
    else if (arg === "--yes" || arg === "-y") args.yes = true;
    else if (arg === "--features") {
      args.features = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--features=")) {
      args.features = arg.slice("--features=".length);
    } else if (arg === "--root") {
      args.rootDir = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith("--root=")) {
      args.rootDir = arg.slice("--root=".length);
    }
  }
  return args;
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

function resolveRoot(args: CliArgs): string {
  if (args.rootDir) return path.resolve(args.rootDir);
  const here = path.dirname(fileURLToPath(import.meta.url));
  return findRepoRoot(path.resolve(here, "../../.."));
}

async function selectInteractively(current: FeatureId[]): Promise<FeatureId[]> {
  const options = availableFeatures().map((feature) => ({
    value: feature.id,
    label: feature.label,
    hint: feature.description,
  }));

  const result = await p.multiselect({
    message: "Select optional features (Space to toggle, Enter to confirm)",
    options,
    initialValues: current.filter((id) => availableFeatures().some((f) => f.id === id)),
    required: false,
  });

  if (p.isCancel(result)) {
    p.cancel("No changes saved.");
    process.exit(0);
  }

  return result as FeatureId[];
}

function printResolution(selected: FeatureId[]) {
  const resolved = resolveFeatures(selected);
  if (resolved.autoIncluded.length > 0) {
    p.log.info(
      `Auto-included dependencies: ${resolved.autoIncluded
        .map((id) => getFeature(id).label)
        .join(", ")}`,
    );
  }
  if (resolved.enabled.length === 0) {
    p.log.warn("No optional features enabled.");
  } else {
    p.log.success(`Enabled: ${resolved.enabled.map((id) => getFeature(id).label).join(", ")}`);
  }
  return resolved;
}

export async function runFeaturesCli(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    printHelp();
    return;
  }

  const rootDir = resolveRoot(args);
  const current = loadFeatures({ rootDir });

  p.intro(pc.bgCyan(pc.black(" gitzmo features ")));
  p.log.message(`Repo: ${rootDir}`);
  p.log.message(
    `Current source: ${current.source}${
      current.enabled.length ? ` (${current.enabled.join(", ")})` : " (none)"
    }`,
  );

  let selected: FeatureId[];

  if (args.none) {
    selected = [];
  } else if (args.all) {
    selected = availableFeatures().map((f) => f.id);
  } else if (args.features !== undefined) {
    selected = parseFeatureList(args.features);
    assertAvailable(selected);
  } else if (!process.stdin.isTTY) {
    p.log.error("Non-interactive terminal. Pass --features, --all, or --none.");
    process.exit(1);
  } else {
    selected = await selectInteractively(current.selected);
  }

  const resolved = printResolution(selected);

  const needsConfirm =
    process.stdin.isTTY && !args.yes && (args.features !== undefined || args.all || args.none);
  if (needsConfirm) {
    const ok = await p.confirm({
      message: "Write selection and regenerate registries?",
      initialValue: true,
    });
    if (p.isCancel(ok) || !ok) {
      p.cancel("No changes saved.");
      process.exit(0);
    }
  }

  const result = applySelection(selected, { rootDir });
  p.log.step(`Wrote ${result.featuresFile}`);
  for (const file of result.files) {
    p.log.step(`Generated ${path.relative(rootDir, file)}`);
  }
  p.outro(
    resolved.enabled.length
      ? pc.green("Feature selection saved. Restart web/api/worker to pick up changes.")
      : pc.yellow("Optional features disabled. Core app routes remain available."),
  );
}

const entry = process.argv[1] ? path.resolve(process.argv[1]) : "";
const self = fileURLToPath(import.meta.url);
if (entry === self || entry.endsWith(`${path.sep}cli.ts`) || entry.includes("gitzmo-features")) {
  runFeaturesCli().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
