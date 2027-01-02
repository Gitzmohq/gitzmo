#!/usr/bin/env node
/**
 * Optional Compose updater sidecar.
 * Listens on the Docker network only. Authenticates with GITZMO_UPDATER_TOKEN.
 * Does not accept arbitrary commands: fixed git pull + compose rebuild sequence.
 */

import { spawn } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import {
  buildConfigArgs,
  buildUpdaterRefreshHelperArgs,
  buildUpdateUpArgs,
  composeReportedUnsetVariables,
  formatCommandError,
  hostMountMissingMessage,
  missingRequiredEnvKeys,
  parseComposeFiles,
  pickCheckoutDir,
  readEnvValue,
  stampEnvContents,
} from "./lib.mjs";

const PORT = Number.parseInt(process.env.PORT || "9090", 10);
const TOKEN = process.env.GITZMO_UPDATER_TOKEN || "";
const GITHUB_REF = process.env.GITZMO_GITHUB_REF || "main";
const COMPOSE_FILES = parseComposeFiles(
  process.env.GITZMO_COMPOSE_FILES || "docker-compose.yml,docker-compose.prod.yml",
);

const MAX_LOG_LINES = 400;

/** @type {{
 *  state: "idle" | "running" | "succeeded" | "failed";
 *  phase: string | null;
 *  message: string | null;
 *  startedAt: string | null;
 *  finishedAt: string | null;
 *  log: string[];
 * }} */
const status = {
  state: "idle",
  phase: null,
  message: null,
  startedAt: null,
  finishedAt: null,
  log: [],
};

function appendLog(line) {
  const text = String(line).replace(/\r/g, "").trimEnd();
  if (!text) return;
  for (const part of text.split("\n")) {
    status.log.push(part);
  }
  if (status.log.length > MAX_LOG_LINES) {
    status.log = status.log.slice(-MAX_LOG_LINES);
  }
}

function setPhase(phase, message) {
  status.phase = phase;
  status.message = message;
  appendLog(`[${phase}] ${message}`);
}

function authorize(req) {
  if (!TOKEN || TOKEN.length < 16) return false;
  const header = req.headers.authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return false;
  const provided = Buffer.from(match[1]);
  const expected = Buffer.from(TOKEN);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

function sendJson(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function checkoutLooksPresent(dir) {
  return existsSync(join(dir, ".git")) || existsSync(join(dir, "docker-compose.yml"));
}

function resolveCheckoutDir(preferred) {
  const found = pickCheckoutDir(
    [
      preferred,
      process.env.GITZMO_COMPOSE_PROJECT_DIR,
      process.env.GITZMO_HOST_PROJECT_DIR,
      "/checkout",
    ],
    (dir) => existsSync(dir) && checkoutLooksPresent(dir),
  );
  if (!found) {
    throw new Error(
      "Checkout is not visible inside the updater. Set GITZMO_HOST_PROJECT_DIR to the absolute host path and recreate the updater.",
    );
  }
  return found;
}

/**
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd?: string; env?: NodeJS.ProcessEnv; logStdout?: boolean }} [options]
 */
function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    appendLog(`$ ${command} ${args.join(" ")}`);
    let stderr = "";
    const logStdout = options.logStdout !== false;
    const child = spawn(command, args, {
      cwd: options.cwd || resolveCheckoutDir(),
      env: { ...process.env, ...(options.env || {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => {
      if (logStdout) appendLog(chunk.toString("utf8"));
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stderr += text;
      appendLog(text);
    });
    child.on("error", (error) => {
      reject(
        new Error(
          `${command} failed to start: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
    });
    child.on("close", (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(formatCommandError(command, args, code, stderr)));
    });
  });
}

/**
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd?: string; env?: NodeJS.ProcessEnv }} [options]
 * @returns {Promise<string>}
 */
function runCapture(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const child = spawn(command, args, {
      cwd: options.cwd || resolveCheckoutDir(),
      env: { ...process.env, ...(options.env || {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      reject(
        new Error(
          `${command} failed to start: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
    });
    child.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(formatCommandError(command, args, code, stderr)));
    });
  });
}

function detectContainerId() {
  if (process.env.HOSTNAME) return process.env.HOSTNAME;
  try {
    const cgroup = readFileSync("/proc/self/cgroup", "utf8");
    for (const line of cgroup.split("\n")) {
      const match = line.match(/([a-f0-9]{64})/);
      if (match) return match[1];
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Read Compose labels from this container via the mounted Docker socket.
 * @returns {Promise<{ projectName: string; workingDir: string }>}
 */
async function readSelfComposeLabels() {
  const containerId = detectContainerId();
  if (!containerId) {
    return { projectName: "", workingDir: "" };
  }
  try {
    const raw = await runCapture("docker", [
      "inspect",
      containerId,
      "--format",
      "{{json .Config.Labels}}",
    ]);
    const labels = JSON.parse(raw.trim() || "null");
    if (!labels || typeof labels !== "object") {
      return { projectName: "", workingDir: "" };
    }
    return {
      projectName: String(labels["com.docker.compose.project"] || ""),
      workingDir: String(labels["com.docker.compose.project.working_dir"] || ""),
    };
  } catch (error) {
    appendLog(
      `docker inspect for Compose labels failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return { projectName: "", workingDir: "" };
  }
}

async function resolveComposeContext() {
  let projectName = (process.env.GITZMO_COMPOSE_PROJECT_NAME || "").trim();
  let hostProjectDir = (process.env.GITZMO_HOST_PROJECT_DIR || "").trim();

  if (!projectName || !hostProjectDir) {
    setPhase("detect", "Reading Compose project labels from this container");
    const labels = await readSelfComposeLabels();
    if (!projectName) projectName = labels.projectName.trim();
    if (!hostProjectDir) hostProjectDir = labels.workingDir.trim();
  }

  if (!projectName) {
    throw new Error(
      "Compose project name unknown. Set GITZMO_COMPOSE_PROJECT_NAME or run the updater under Compose (label com.docker.compose.project).",
    );
  }
  if (!hostProjectDir) {
    throw new Error(
      "Host project directory unknown. Set GITZMO_HOST_PROJECT_DIR or run the updater under Compose (label com.docker.compose.project.working_dir).",
    );
  }

  if (!existsSync(hostProjectDir) || !checkoutLooksPresent(hostProjectDir)) {
    throw new Error(hostMountMissingMessage(hostProjectDir));
  }

  appendLog(`compose project: ${projectName}`);
  appendLog(`host project dir: ${hostProjectDir}`);
  return { projectName, hostProjectDir };
}

function resolveComposeProfiles(checkoutDir) {
  const fromEnv = (process.env.COMPOSE_PROFILES || "").trim();
  if (fromEnv) return fromEnv;

  const envPath = join(checkoutDir, ".env");
  if (existsSync(envPath)) {
    try {
      const fromFile = readEnvValue(readFileSync(envPath, "utf8"), "COMPOSE_PROFILES");
      if (fromFile?.trim()) return fromFile.trim();
    } catch (error) {
      appendLog(
        `could not read COMPOSE_PROFILES from .env: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  // Updater only runs with the with-updater profile; keep it enabled so
  // --remove-orphans does not treat the sidecar as outside the project.
  return "with-updater";
}

function assertEnvFileReady(checkoutDir) {
  const envPath = join(checkoutDir, ".env");
  if (!existsSync(envPath)) {
    throw new Error(`.env is missing at ${envPath}. Compose cannot resolve required variables.`);
  }
  const contents = readFileSync(envPath, "utf8");
  const missing = missingRequiredEnvKeys(contents);
  if (missing.length > 0) {
    throw new Error(
      `Required variables are missing or unset in .env: ${missing.join(", ")}. Update aborted.`,
    );
  }
}

async function stampVersionEnv(checkoutDir) {
  const envPath = join(checkoutDir, ".env");
  if (!existsSync(envPath)) {
    throw new Error(`.env is missing at ${envPath}. Compose cannot resolve required variables.`);
  }
  const sha = (await runCapture("git", ["rev-parse", "HEAD"], { cwd: checkoutDir })).trim();
  if (!/^[a-f0-9]{7,40}$/i.test(sha)) {
    throw new Error(`Could not resolve HEAD sha after pull (got: ${sha || "empty"})`);
  }
  const buildTime = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const existing = readFileSync(envPath, "utf8");
  const next = stampEnvContents(existing, { gitSha: sha, buildTime });
  writeFileSync(envPath, next, "utf8");
  appendLog("stamped GITZMO_GIT_SHA and GITZMO_BUILD_TIME in .env");
  return { gitSha: sha, buildTime };
}

async function runUpdate() {
  status.state = "running";
  status.startedAt = new Date().toISOString();
  status.finishedAt = null;
  status.log = [];
  try {
    const checkoutDir = resolveCheckoutDir();

    setPhase("fetch", `Fetching origin/${GITHUB_REF}`);
    await run("git", ["fetch", "origin", GITHUB_REF], { cwd: checkoutDir });

    setPhase("checkout", `Checking out ${GITHUB_REF}`);
    await run("git", ["checkout", GITHUB_REF], { cwd: checkoutDir });

    setPhase("pull", `Fast-forwarding to origin/${GITHUB_REF}`);
    await run("git", ["pull", "--ff-only", "origin", GITHUB_REF], { cwd: checkoutDir });

    setPhase("stamp", "Writing version fields into .env");
    await stampVersionEnv(checkoutDir);
    assertEnvFileReady(checkoutDir);

    const { projectName, hostProjectDir } = await resolveComposeContext();
    const composeOptions = {
      projectName,
      hostProjectDir,
      composeFiles: COMPOSE_FILES,
      checkoutDir: hostProjectDir,
    };
    const composeEnv = {
      COMPOSE_PROFILES: resolveComposeProfiles(hostProjectDir),
    };
    appendLog(`COMPOSE_PROFILES=${composeEnv.COMPOSE_PROFILES}`);

    setPhase("config", "Validating Compose config (quiet; interpolated values are not logged)");
    const configStderr = await run("docker", buildConfigArgs(composeOptions), {
      cwd: hostProjectDir,
      env: composeEnv,
      logStdout: false,
    });
    if (composeReportedUnsetVariables(configStderr)) {
      throw new Error(
        "Compose reported unset variables while validating config. Check .env and GITZMO_HOST_PROJECT_DIR.",
      );
    }

    setPhase(
      "rebuild",
      "Rebuilding migrate, web, api, and worker (updater left running until the end)",
    );
    await run("docker", buildUpdateUpArgs(composeOptions), {
      cwd: hostProjectDir,
      env: composeEnv,
    });

    setPhase("done", "Update finished. Services are restarting; reconnect shortly.");
    status.state = "succeeded";
    status.finishedAt = new Date().toISOString();

    // Refresh the updater last from a helper container. Recreating this
    // container from inside itself kills the Compose client mid-run.
    const refreshArgs = buildUpdaterRefreshHelperArgs({
      ...composeOptions,
      composeProfiles: composeEnv.COMPOSE_PROFILES,
      helperName: `gitzmo-updater-refresh-${Date.now()}`,
    });
    setTimeout(() => {
      appendLog(`$ docker ${refreshArgs.join(" ")} (deferred updater refresh)`);
      const child = spawn("docker", refreshArgs, {
        cwd: hostProjectDir,
        env: { ...process.env, ...composeEnv },
        stdio: "ignore",
        detached: true,
      });
      child.on("error", (error) => {
        appendLog(
          `updater refresh failed to start: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
      child.unref();
    }, 4000);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Update failed";
    setPhase("error", message);
    status.state = "failed";
    status.finishedAt = new Date().toISOString();
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/healthz") {
    sendJson(res, 200, { ok: true, service: "updater" });
    return;
  }

  if (!authorize(req)) {
    sendJson(res, 401, { error: "unauthorized" });
    return;
  }

  if (req.method === "GET" && url.pathname === "/status") {
    sendJson(res, 200, { ...status });
    return;
  }

  if (req.method === "POST" && url.pathname === "/update") {
    if (status.state === "running") {
      sendJson(res, 409, { error: "update already running", ...status });
      return;
    }
    // Fire and return; clients poll /status for progress.
    void runUpdate();
    sendJson(res, 202, {
      ok: true,
      message: "Update started",
      state: "running",
    });
    return;
  }

  sendJson(res, 404, { error: "not found" });
});

if (!TOKEN || TOKEN.length < 16) {
  console.error("GITZMO_UPDATER_TOKEN must be set (min 16 chars)");
  process.exit(1);
}

server.listen(PORT, "0.0.0.0", () => {
  console.log(`gitzmo updater listening on :${PORT}`);
  try {
    console.log(`project dir: ${resolveCheckoutDir()}`);
  } catch (error) {
    console.log(
      `project dir: unresolved (${error instanceof Error ? error.message : String(error)})`,
    );
  }
  console.log(`compose files: ${COMPOSE_FILES.join(", ")}`);
});
