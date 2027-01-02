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

/**
 * @param {string} value
 */
function hasControlCharacters(value) {
  const text = String(value);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/**
 * @param {string} value
 * @param {string} [key]
 */
export function assertSafeEnvValue(value, key) {
  if (hasControlCharacters(value)) {
    const label = key ? ` for ${key}` : "";
    throw new Error(`Env value${label} contains control characters`);
  }
}

/**
 * Quote a value for .env; escape `\`, `"`, and `$` (Compose interpolation).
 * @param {string} value
 * @param {string} [key]
 */
export function formatEnvFileValue(value, key) {
  assertSafeEnvValue(value, key);
  const escaped = String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\$/g, "\\$");
  return `"${escaped}"`;
}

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
      value = value.slice(1, -1).replace(/\\\$/g, "$").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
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
 * Values are quoted safely; control characters are rejected. Never log values.
 *
 * @param {string} contents
 * @param {Record<string, string>} replacements
 * @returns {string}
 */
export function upsertEnvValues(contents, replacements) {
  const keys = Object.keys(replacements);
  if (keys.length === 0) return contents;

  for (const key of keys) {
    assertSafeEnvValue(replacements[key] ?? "", key);
  }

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
      return `${key}=${formatEnvFileValue(replacements[key] ?? "", key)}`;
    }
    return line;
  });

  for (const key of keys) {
    if (!seen.has(key)) {
      next.push(`${key}=${formatEnvFileValue(replacements[key] ?? "", key)}`);
    }
  }

  const body = next.join("\n");
  return hadTrailingNewline ? `${body}\n` : body;
}

/**
 * Atomically write .env: temp file in the same dir, preserve ownership/mode of an
 * existing file (so a root updater does not leave .env unreadable to the host user),
 * fsync, then rename. New files default to mode 0600.
 *
 * @param {string} envPath
 * @param {string} contents
 * @param {{
 *   openSync: typeof import("node:fs").openSync;
 *   writeSync: typeof import("node:fs").writeSync;
 *   fsyncSync: typeof import("node:fs").fsyncSync;
 *   closeSync: typeof import("node:fs").closeSync;
 *   renameSync: typeof import("node:fs").renameSync;
 *   unlinkSync: typeof import("node:fs").unlinkSync;
 *   chmodSync: typeof import("node:fs").chmodSync;
 *   fchownSync?: typeof import("node:fs").fchownSync;
 *   chownSync?: typeof import("node:fs").chownSync;
 *   statSync?: typeof import("node:fs").statSync;
 *   existsSync?: typeof import("node:fs").existsSync;
 *   join: typeof import("node:path").join;
 *   dirname: typeof import("node:path").dirname;
 * }} fsApi
 */
export function writeEnvFileAtomic(envPath, contents, fsApi) {
  const body = contents.endsWith("\n") ? contents : `${contents}\n`;
  const dir = fsApi.dirname(envPath);
  const tmpPath = fsApi.join(
    dir,
    `.env.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`,
  );

  /** @type {{ mode: number; uid?: number; gid?: number }} */
  let ownership = { mode: 0o600 };
  try {
    if (fsApi.statSync && (!fsApi.existsSync || fsApi.existsSync(envPath))) {
      const st = fsApi.statSync(envPath);
      ownership = {
        mode: st.mode & 0o777,
        uid: st.uid,
        gid: st.gid,
      };
    }
  } catch {
    ownership = { mode: 0o600 };
  }

  let fd;
  try {
    fd = fsApi.openSync(tmpPath, "wx", ownership.mode);
    fsApi.writeSync(fd, body, undefined, "utf8");
    fsApi.fsyncSync(fd);
    if (
      ownership.uid !== undefined &&
      ownership.gid !== undefined &&
      typeof fsApi.fchownSync === "function"
    ) {
      fsApi.fchownSync(fd, ownership.uid, ownership.gid);
    }
    fsApi.closeSync(fd);
    fd = undefined;
    if (
      ownership.uid !== undefined &&
      ownership.gid !== undefined &&
      typeof fsApi.fchownSync !== "function" &&
      typeof fsApi.chownSync === "function"
    ) {
      fsApi.chownSync(tmpPath, ownership.uid, ownership.gid);
    }
    fsApi.renameSync(tmpPath, envPath);
    try {
      fsApi.chmodSync(envPath, ownership.mode);
    } catch {
      // Best-effort on platforms that ignore mode.
    }
  } catch (error) {
    if (fd !== undefined) {
      try {
        fsApi.closeSync(fd);
      } catch {
        // ignore
      }
    }
    try {
      fsApi.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw error;
  }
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
