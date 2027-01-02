/**
 * Pure helpers for the Compose updater sidecar.
 * Kept separate from the HTTP server so argument building and .env stamping are testable.
 */

/** Services rebuilt on update. Excludes updater so the sidecar is not killed mid-run. */
export const UPDATE_SERVICES = ["migrate", "web", "api", "worker"];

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
 * Relative names are read from the bind-mounted checkout; absolute paths are kept.
 *
 * @param {string} file
 * @param {string} checkoutDir
 */
export function resolveComposeFilePath(file, checkoutDir = "/checkout") {
  if (file.startsWith("/")) return file;
  const base = checkoutDir.replace(/\/$/, "");
  return `${base}/${file}`;
}

/**
 * Build argv for `docker` that invokes the Compose plugin correctly.
 * Always includes the `compose` subcommand, project name (`-p`), and host
 * `--project-directory` so relative bind mounts resolve on the Docker host.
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
    checkoutDir = "/checkout",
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
 * Args to validate the resolved Compose project (paths, project name, profiles).
 *
 * @param {Omit<Parameters<typeof buildComposeArgs>[0], "subcommand">} options
 */
export function buildConfigArgs(options) {
  return buildComposeArgs({
    ...options,
    subcommand: ["config"],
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
