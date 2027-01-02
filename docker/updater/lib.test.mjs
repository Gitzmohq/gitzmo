import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildComposeArgs,
  buildConfigArgs,
  buildUpdaterRefreshArgs,
  buildUpdateUpArgs,
  formatCommandError,
  parseComposeFiles,
  readEnvValue,
  resolveComposeFilePath,
  stampEnvContents,
  UPDATE_SERVICES,
} from "./lib.mjs";

describe("parseComposeFiles", () => {
  it("splits, trims, and drops empties", () => {
    assert.deepEqual(parseComposeFiles("docker-compose.yml, docker-compose.mac.yml ,"), [
      "docker-compose.yml",
      "docker-compose.mac.yml",
    ]);
  });
});

describe("resolveComposeFilePath", () => {
  it("keeps absolute paths and prefixes relative ones with checkout", () => {
    assert.equal(resolveComposeFilePath("/abs/file.yml"), "/abs/file.yml");
    assert.equal(
      resolveComposeFilePath("docker-compose.yml", "/checkout"),
      "/checkout/docker-compose.yml",
    );
    assert.equal(
      resolveComposeFilePath("docker-compose.yml", "/checkout/"),
      "/checkout/docker-compose.yml",
    );
  });
});

describe("buildComposeArgs", () => {
  const base = {
    projectName: "gitzmo",
    hostProjectDir: "/Users/me/gitzmo",
    composeFiles: ["docker-compose.yml", "docker-compose.mac.yml"],
    checkoutDir: "/checkout",
  };

  it("includes the compose subcommand, -p, and --project-directory", () => {
    const args = buildComposeArgs({
      ...base,
      subcommand: ["up", "-d", "--build"],
    });
    assert.deepEqual(args.slice(0, 5), [
      "compose",
      "-p",
      "gitzmo",
      "--project-directory",
      "/Users/me/gitzmo",
    ]);
    assert.equal(args[0], "compose");
  });

  it("points -f at checkout paths so files are readable inside the container", () => {
    const args = buildComposeArgs({
      ...base,
      subcommand: ["config"],
    });
    assert.deepEqual(args, [
      "compose",
      "-p",
      "gitzmo",
      "--project-directory",
      "/Users/me/gitzmo",
      "-f",
      "/checkout/docker-compose.yml",
      "-f",
      "/checkout/docker-compose.mac.yml",
      "config",
    ]);
  });

  it("rejects missing project name or host directory", () => {
    assert.throws(
      () =>
        buildComposeArgs({
          ...base,
          projectName: "",
          subcommand: ["config"],
        }),
      /project name/i,
    );
    assert.throws(
      () =>
        buildComposeArgs({
          ...base,
          hostProjectDir: "",
          subcommand: ["config"],
        }),
      /host project directory/i,
    );
  });
});

describe("buildUpdateUpArgs", () => {
  it("rebuilds migrate/web/api/worker and does not list updater", () => {
    const args = buildUpdateUpArgs({
      projectName: "gitzmo",
      hostProjectDir: "/opt/gitzmo",
      composeFiles: ["docker-compose.yml"],
    });
    assert.ok(args.includes("compose"));
    assert.ok(args.includes("up"));
    for (const service of UPDATE_SERVICES) {
      assert.ok(args.includes(service), `expected service ${service}`);
    }
    assert.equal(args.includes("updater"), false);
    assert.deepEqual(args.slice(-4), UPDATE_SERVICES);
  });
});

describe("buildConfigArgs / buildUpdaterRefreshArgs", () => {
  it("builds config and deferred updater refresh commands", () => {
    const shared = {
      projectName: "gitzmo",
      hostProjectDir: "/opt/gitzmo",
      composeFiles: ["docker-compose.yml", "docker-compose.prod.yml"],
    };
    assert.ok(buildConfigArgs(shared).includes("config"));
    const refresh = buildUpdaterRefreshArgs(shared);
    assert.ok(refresh.includes("updater"));
    assert.ok(refresh.includes("--no-deps"));
  });
});

describe("stampEnvContents", () => {
  it("updates existing stamp lines and leaves other keys untouched", () => {
    const input = [
      "BETTER_AUTH_SECRET=keep-me",
      "GITZMO_GIT_SHA=oldshaoldshaoldshaoldshaoldshaoldshaold",
      "DATABASE_URL=postgres://local",
      "GITZMO_BUILD_TIME=2020-01-01T00:00:00Z",
      "",
    ].join("\n");

    const out = stampEnvContents(input, {
      gitSha: "abcdefabcdefabcdefabcdefabcdefabcdefabcd",
      buildTime: "2026-01-02T12:00:00Z",
    });

    assert.equal(
      out,
      [
        "BETTER_AUTH_SECRET=keep-me",
        "GITZMO_GIT_SHA=abcdefabcdefabcdefabcdefabcdefabcdefabcd",
        "DATABASE_URL=postgres://local",
        "GITZMO_BUILD_TIME=2026-01-02T12:00:00Z",
        "",
      ].join("\n"),
    );
  });

  it("appends missing stamp keys without rewriting the rest", () => {
    const input = "FOO=bar\n";
    const out = stampEnvContents(input, {
      gitSha: "1111111111111111111111111111111111111111",
      buildTime: "2026-01-02T12:34:56Z",
    });
    assert.equal(
      out,
      [
        "FOO=bar",
        "GITZMO_GIT_SHA=1111111111111111111111111111111111111111",
        "GITZMO_BUILD_TIME=2026-01-02T12:34:56Z",
        "",
      ].join("\n"),
    );
  });

  it("creates both keys for an empty .env", () => {
    const out = stampEnvContents("", {
      gitSha: "2222222222222222222222222222222222222222",
      buildTime: "2026-06-01T00:00:00Z",
    });
    assert.equal(
      out,
      "GITZMO_GIT_SHA=2222222222222222222222222222222222222222\nGITZMO_BUILD_TIME=2026-06-01T00:00:00Z\n",
    );
  });

  it("does not treat commented stamp lines as live values", () => {
    const input = "# GITZMO_GIT_SHA=commented\nAPP_URL=http://localhost\n";
    const out = stampEnvContents(input, {
      gitSha: "3333333333333333333333333333333333333333",
      buildTime: "2026-07-01T00:00:00Z",
    });
    assert.match(out, /^# GITZMO_GIT_SHA=commented\n/m);
    assert.match(out, /^GITZMO_GIT_SHA=3333333333333333333333333333333333333333$/m);
    assert.match(out, /^GITZMO_BUILD_TIME=2026-07-01T00:00:00Z$/m);
  });
});

describe("readEnvValue", () => {
  it("reads uncommented values and strips quotes", () => {
    const contents = ["# COMPOSE_PROFILES=nope", 'COMPOSE_PROFILES="with-updater"', "FOO=1"].join(
      "\n",
    );
    assert.equal(readEnvValue(contents, "COMPOSE_PROFILES"), "with-updater");
    assert.equal(readEnvValue(contents, "MISSING"), undefined);
  });
});

describe("formatCommandError", () => {
  it("includes exit code and stderr tail", () => {
    const message = formatCommandError(
      "docker",
      ["compose", "-p", "gitzmo", "up", "-d"],
      125,
      "Usage:  docker [OPTIONS] COMMAND\n\nbad flag\n",
    );
    assert.match(message, /docker compose -p gitzmo/);
    assert.match(message, /exited with code 125/);
    assert.match(message, /bad flag/);
  });
});
