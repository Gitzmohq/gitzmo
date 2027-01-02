#!/usr/bin/env node
/**
 * Optional Compose updater sidecar.
 * Listens on the Docker network only. Authenticates with GITZMO_UPDATER_TOKEN.
 * Does not accept arbitrary commands: fixed git pull + compose rebuild sequence.
 */

import { spawn } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number.parseInt(process.env.PORT || "9090", 10);
const TOKEN = process.env.GITZMO_UPDATER_TOKEN || "";
const PROJECT_DIR = process.env.GITZMO_COMPOSE_PROJECT_DIR || "/checkout";
const GITHUB_REF = process.env.GITZMO_GITHUB_REF || "main";
const COMPOSE_FILES = (
  process.env.GITZMO_COMPOSE_FILES || "docker-compose.yml,docker-compose.prod.yml"
)
  .split(",")
  .map((part) => part.trim())
  .filter(Boolean);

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

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    appendLog(`$ ${command} ${args.join(" ")}`);
    const child = spawn(command, args, {
      cwd: options.cwd || PROJECT_DIR,
      env: { ...process.env, ...(options.env || {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => appendLog(chunk.toString("utf8")));
    child.stderr.on("data", (chunk) => appendLog(chunk.toString("utf8")));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code}`));
    });
  });
}

function composeArgs(subcommand) {
  const files = [];
  for (const file of COMPOSE_FILES) {
    files.push("-f", file);
  }
  return [...files, ...subcommand];
}

async function runUpdate() {
  status.state = "running";
  status.startedAt = new Date().toISOString();
  status.finishedAt = null;
  status.log = [];
  try {
    setPhase("fetch", `Fetching origin/${GITHUB_REF}`);
    await run("git", ["fetch", "origin", GITHUB_REF]);

    setPhase("checkout", `Checking out ${GITHUB_REF}`);
    await run("git", ["checkout", GITHUB_REF]);

    setPhase("pull", `Fast-forwarding to origin/${GITHUB_REF}`);
    await run("git", ["pull", "--ff-only", "origin", GITHUB_REF]);

    setPhase("rebuild", "Rebuilding and restarting Compose services");
    await run("docker", composeArgs(["up", "-d", "--build", "--remove-orphans"]));

    setPhase("done", "Update finished. Services are restarting; reconnect shortly.");
    status.state = "succeeded";
    status.finishedAt = new Date().toISOString();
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
  console.log(`project dir: ${PROJECT_DIR}`);
  console.log(`compose files: ${COMPOSE_FILES.join(", ")}`);
});
