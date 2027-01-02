/**
 * Pure helpers for the Compose updater sidecar.
 * Kept separate from the HTTP server so argument building and .env stamping are testable.
 */

/** Services rebuilt on update. Excludes updater so the sidecar is not killed mid-run. */
export const UPDATE_SERVICES = ["migrate", "web", "api", "worker"];

/** Keys that must resolve before a Compose rebuild. Values are never logged. */
export const REQUIRED_ENV_KEYS = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "GITZMO_UPDATER_TOKEN",
  "GITZMO_GIT_SHA",
];

/** Keys that are always required (DATABASE_URL may be satisfied by POSTGRES_PASSWORD). */
export const ALWAYS_REQUIRED_ENV_KEYS = [
  "BETTER_AUTH_SECRET",
  "GITZMO_UPDATER_TOKEN",
  "GITZMO_GIT_SHA",
];

/**
 * @param {string} raw
 * @returns {string[]}
 */
export function parseComposeFiles(raw) {
  return String(raw || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Resolve a compose file path for use inside the updater container.
 * Relative names are read from the checkout mount; absolute paths are kept.
 *
 * @param {string} file
 * @param {string} checkoutDir
 */
export function resolveComposeFilePath(file, checkoutDir) {
  if (file.startsWith("/")) return file;
  const base = String(checkoutDir || "").replace(/\/$/, "");
  if (!base) {
    throw new Error("checkout directory is required to resolve compose files");
  }
  return `${base}/${file}`;
}

/**
 * Pick the first existing checkout directory from candidate paths.
 *
 * @param {Array<string | undefined | null>} candidates
 * @param {(path: string) => boolean} existsFn
 * @returns {string}
 */
export function pickCheckoutDir(candidates, existsFn) {
  for (const raw of candidates) {
    const dir = String(raw || "").trim();
    if (!dir) continue;
    if (existsFn(dir)) return dir;
  }
  return "";
}

/**
 * Build argv for `docker` that invokes the Compose plugin correctly.
 * Always includes the `compose` subcommand, project name (`-p`), and
 * `--project-directory` set to the host checkout path. That path must also
 * be mounted at the same location inside the updater so Compose can read
 * `.env` and compose files, while bind-mount sources stay host paths.
 *
 * @param {{
 *   projectName: string;
 *   hostProjectDir: string;
 *   composeFiles: string[];
 *   checkoutDir?: string;
 *   subcommand: string[];
 * }} options
 * @returns {string[]}
 */
export function buildComposeArgs(options) {
  const {
    projectName,
    hostProjectDir,
    composeFiles,
    checkoutDir = hostProjectDir,
    subcommand,
  } = options;

  if (!projectName) {
    throw new Error("compose project name is required");
  }
  if (!hostProjectDir) {
    throw new Error("host project directory is required");
  }
  if (!composeFiles?.length) {
    throw new Error("at least one compose file is required");
  }
  if (!subcommand?.length) {
    throw new Error("compose subcommand is required");
  }

  /** @type {string[]} */
  const args = ["compose", "-p", projectName, "--project-directory", hostProjectDir];
  for (const file of composeFiles) {
    args.push("-f", resolveComposeFilePath(file, checkoutDir));
  }
  args.push(...subcommand);
  return args;
}

/**
 * Args to rebuild and restart app services without recreating the updater.
 *
 * @param {Omit<Parameters<typeof buildComposeArgs>[0], "subcommand">} options
 */
export function buildUpdateUpArgs(options) {
  return buildComposeArgs({
    ...options,
    subcommand: ["up", "-d", "--build", "--remove-orphans", ...UPDATE_SERVICES],
  });
}

/**
 * Args to validate the resolved Compose project without printing interpolated config.
 *
 * @param {Omit<Parameters<typeof buildComposeArgs>[0], "subcommand">} options
 */
export function buildConfigArgs(options) {
  return buildComposeArgs({
    ...options,
    subcommand: ["config", "--quiet"],
  });
}

/**
 * Args to refresh the updater image last (optional, after the update succeeds).
 *
 * @param {Omit<Parameters<typeof buildComposeArgs>[0], "subcommand">} options
 */
export function buildUpdaterRefreshArgs(options) {
  return buildComposeArgs({
    ...options,
    subcommand: ["up", "-d", "--build", "--no-deps", "updater"],
  });
}

/**
 * Recreate the updater from a helper container so the current updater is not
 * killed in the middle of `docker compose up`.
 *
 * @param {Parameters<typeof buildUpdaterRefreshArgs>[0] & {
 *   composeProfiles?: string;
 *   helperName?: string;
 * }} options
 * @returns {string[]}
 */
export function buildUpdaterRefreshHelperArgs(options) {
  const hostProjectDir = options.hostProjectDir;
  if (!hostProjectDir) {
    throw new Error("host project directory is required");
  }
  const profiles = String(options.composeProfiles || "with-updater").trim() || "with-updater";
  const helperName = options.helperName || "gitzmo-updater-refresh";
  return [
    "run",
    "-d",
    "--rm",
    "--name",
    helperName,
    "-v",
    "/var/run/docker.sock:/var/run/docker.sock",
    "-v",
    `${hostProjectDir}:${hostProjectDir}`,
    "-w",
    hostProjectDir,
    "-e",
    `COMPOSE_PROFILES=${profiles}`,
    "-e",
    `GITZMO_HOST_PROJECT_DIR=${hostProjectDir}`,
    "docker:27-cli",
    ...buildUpdaterRefreshArgs(options),
  ];
}

/**
 * Read a single KEY=value from .env-style contents (first uncommented match).
 *
 * @param {string} contents
 * @param {string} key
 * @returns {string | undefined}
 */
export function readEnvValue(contents, key) {
  const lines = String(contents).split(/\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (!trimmed.startsWith(`${key}=`)) continue;
    let value = trimmed.slice(key.length + 1);
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

/**
 * Return required keys that are missing, empty, or still "unknown".
 * Never includes values.
 * DATABASE_URL may be empty when POSTGRES_PASSWORD is set (bundled auto-connect).
 *
 * @param {string} contents
 * @param {string[]} [keys]
 * @returns {string[]}
 */
export function missingRequiredEnvKeys(contents, keys = REQUIRED_ENV_KEYS) {
  /** @type {string[]} */
  const missing = [];
  const checkKeys = keys.includes("DATABASE_URL")
    ? keys.filter((key) => key !== "DATABASE_URL")
    : keys;
  for (const key of checkKeys) {
    const value = readEnvValue(contents, key);
    if (value === undefined || value.trim() === "") {
      missing.push(key);
      continue;
    }
    if (key === "GITZMO_GIT_SHA" && value.trim().toLowerCase() === "unknown") {
      missing.push(key);
    }
  }
  if (keys.includes("DATABASE_URL")) {
    const databaseUrl = readEnvValue(contents, "DATABASE_URL");
    const postgresPassword = readEnvValue(contents, "POSTGRES_PASSWORD");
    const hasDatabaseUrl = Boolean(databaseUrl?.trim());
    const hasBundledPassword = Boolean(postgresPassword?.trim());
    if (!hasDatabaseUrl && !hasBundledPassword) {
      missing.push("DATABASE_URL");
    }
  }
  return missing;
}

/**
 * Update or append KEY=value lines in .env-style contents.
 * Values are written as-is (caller must not log them). Existing keys are replaced
 * on the first uncommented match; other lines stay intact.
 *
 * @param {string} contents
 * @param {Record<string, string>} replacements
 * @returns {string}
 */
export function upsertEnvValues(contents, replacements) {
  const keys = Object.keys(replacements);
  if (keys.length === 0) return contents;

  const hadTrailingNewline = contents.length === 0 || contents.endsWith("\n");
  const rawLines = contents.length === 0 ? [] : contents.split("\n");
  const lines =
    rawLines.length > 0 && rawLines[rawLines.length - 1] === "" ? rawLines.slice(0, -1) : rawLines;

  /** @type {Set<string>} */
  const seen = new Set();
  const next = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return line;
    for (const key of keys) {
      if (!trimmed.startsWith(`${key}=`)) continue;
      seen.add(key);
      return `${key}=${replacements[key]}`;
    }
    return line;
  });

  for (const key of keys) {
    if (!seen.has(key)) {
      next.push(`${key}=${replacements[key]}`);
    }
  }

  const body = next.join("\n");
  return hadTrailingNewline ? `${body}\n` : body;
}

/**
 * True when Compose reported unset interpolation variables.
 *
 * @param {string} stderr
 */
export function composeReportedUnsetVariables(stderr) {
  return /variable is not set/i.test(String(stderr || ""));
}

/**
 * Update or append GITZMO_GIT_SHA and GITZMO_BUILD_TIME only.
 * All other lines are left byte-for-byte (aside from newline joining).
 *
 * @param {string} contents
 * @param {{ gitSha: string; buildTime: string }} stamp
 * @returns {string}
 */
export function stampEnvContents(contents, stamp) {
  const { gitSha, buildTime } = stamp;
  if (!gitSha) throw new Error("gitSha is required");
  if (!buildTime) throw new Error("buildTime is required");

  const replacements = {
    GITZMO_GIT_SHA: gitSha,
    GITZMO_BUILD_TIME: buildTime,
  };

  const hadTrailingNewline = contents.length === 0 || contents.endsWith("\n");
  const rawLines = contents.length === 0 ? [] : contents.split("\n");
  // split keeps a final empty string when the file ends with \n
  const lines =
    rawLines.length > 0 && rawLines[rawLines.length - 1] === "" ? rawLines.slice(0, -1) : rawLines;

  /** @type {Set<string>} */
  const seen = new Set();
  const next = lines.map((line) => {
    const match = /^(GITZMO_GIT_SHA|GITZMO_BUILD_TIME)=(.*)$/.exec(line);
    if (!match) return line;
    const key = match[1];
    seen.add(key);
    return `${key}=${replacements[key]}`;
  });

  for (const key of /** @type {const} */ (["GITZMO_GIT_SHA", "GITZMO_BUILD_TIME"])) {
    if (!seen.has(key)) {
      next.push(`${key}=${replacements[key]}`);
    }
  }

  const body = next.join("\n");
  return hadTrailingNewline ? `${body}\n` : body;
}

/**
 * Format a failed command for the status log / UI.
 *
 * @param {string} command
 * @param {string[]} args
 * @param {number | null} code
 * @param {string} [stderr]
 */
export function formatCommandError(command, args, code, stderr = "") {
  const summary = [command, ...args.slice(0, 3)].join(" ");
  const suffix = args.length > 3 ? " ..." : "";
  const tail = stderr.replace(/\r/g, "").trim().split("\n").filter(Boolean).slice(-12).join("\n");
  const detail = tail ? `\n${tail}` : "";
  return `${summary}${suffix} exited with code ${code ?? "unknown"}${detail}`;
}

/**
 * Message used when the host checkout is not visible inside the updater.
 *
 * @param {string} hostProjectDir
 */
export function hostMountMissingMessage(hostProjectDir) {
  return (
    `Host project directory is not mounted inside the updater: ${hostProjectDir}. ` +
    "Set GITZMO_HOST_PROJECT_DIR to the absolute host checkout path in .env, then recreate the updater once: " +
    "docker compose --profile with-updater -f docker-compose.yml -f docker-compose.prod.yml up -d --build updater"
  );
}
