import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildComposeArgs,
  buildConfigArgs,
  buildUpdaterRefreshArgs,
  buildUpdaterRefreshHelperArgs,
  buildUpdateUpArgs,
  composeReportedUnsetVariables,
  formatCommandError,
  hostMountMissingMessage,
  missingRequiredEnvKeys,
  parseComposeFiles,
  pickCheckoutDir,
  readEnvValue,
  resolveComposeFilePath,
  stampEnvContents,
  UPDATE_SERVICES,
  upsertEnvValues,
  writeEnvFileAtomic,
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
  it("keeps absolute paths and prefixes relative ones with the checkout dir", () => {
    assert.equal(resolveComposeFilePath("/abs/file.yml", "/Users/me/gitzmo"), "/abs/file.yml");
    assert.equal(
      resolveComposeFilePath("docker-compose.yml", "/Users/me/gitzmo"),
      "/Users/me/gitzmo/docker-compose.yml",
    );
    assert.equal(
      resolveComposeFilePath("docker-compose.yml", "/Users/me/gitzmo/"),
      "/Users/me/gitzmo/docker-compose.yml",
    );
  });
});

describe("pickCheckoutDir", () => {
  it("returns the first existing candidate", () => {
    const exists = new Set(["/opt/gitzmo", "/checkout"]);
    assert.equal(
      pickCheckoutDir(["", "/missing", "/opt/gitzmo", "/checkout"], (dir) => exists.has(dir)),
      "/opt/gitzmo",
    );
    assert.equal(
      pickCheckoutDir(["/nope"], (dir) => exists.has(dir)),
      "",
    );
  });
});

describe("buildComposeArgs", () => {
  const base = {
    projectName: "gitzmo",
    hostProjectDir: "/Users/me/gitzmo",
    composeFiles: ["docker-compose.yml", "docker-compose.mac.yml"],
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

  it("reads compose files from the host path mounted inside the updater", () => {
    const args = buildComposeArgs({
      ...base,
      subcommand: ["config", "--quiet"],
    });
    assert.deepEqual(args, [
      "compose",
      "-p",
      "gitzmo",
      "--project-directory",
      "/Users/me/gitzmo",
      "-f",
      "/Users/me/gitzmo/docker-compose.yml",
      "-f",
      "/Users/me/gitzmo/docker-compose.mac.yml",
      "config",
      "--quiet",
    ]);
  });

  it("rejects missing project name or host directory", () => {
    assert.throws(
      () =>
        buildComposeArgs({
          ...base,
          projectName: "",
          subcommand: ["config", "--quiet"],
        }),
      /project name/i,
    );
    assert.throws(
      () =>
        buildComposeArgs({
          ...base,
          hostProjectDir: "",
          subcommand: ["config", "--quiet"],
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
  it("validates with config --quiet and refreshes updater last", () => {
    const shared = {
      projectName: "gitzmo",
      hostProjectDir: "/opt/gitzmo",
      composeFiles: ["docker-compose.yml", "docker-compose.prod.yml"],
    };
    const configArgs = buildConfigArgs(shared);
    assert.ok(configArgs.includes("config"));
    assert.ok(configArgs.includes("--quiet"));
    assert.equal(configArgs.includes("/checkout/docker-compose.yml"), false);
    const refresh = buildUpdaterRefreshArgs(shared);
    assert.ok(refresh.includes("updater"));
    assert.ok(refresh.includes("--no-deps"));
    const helper = buildUpdaterRefreshHelperArgs({
      ...shared,
      composeProfiles: "with-updater",
      helperName: "gitzmo-updater-refresh-test",
    });
    assert.equal(helper[0], "run");
    assert.ok(helper.includes("-d"));
    assert.ok(helper.includes("docker:27-cli"));
    assert.ok(helper.includes("/opt/gitzmo:/opt/gitzmo"));
    assert.ok(helper.includes("compose"));
    assert.ok(helper.includes("updater"));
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

describe("missingRequiredEnvKeys", () => {
  it("reports missing keys without returning values", () => {
    const contents = [
      "DATABASE_URL=postgres://secret",
      "BETTER_AUTH_SECRET=",
      "GITZMO_UPDATER_TOKEN=token-value-here",
      "GITZMO_GIT_SHA=unknown",
    ].join("\n");
    assert.deepEqual(missingRequiredEnvKeys(contents), ["BETTER_AUTH_SECRET", "GITZMO_GIT_SHA"]);
  });

  it("allows empty DATABASE_URL when POSTGRES_PASSWORD is set", () => {
    const contents = [
      "DATABASE_URL=",
      "POSTGRES_PASSWORD=generated-secret",
      "BETTER_AUTH_SECRET=ci-boot-check-secret-32chars-min!",
      "GITZMO_UPDATER_TOKEN=token-value-here-16",
      "GITZMO_GIT_SHA=abcdefabcdefabcdefabcdefabcdefabcdefabcd",
    ].join("\n");
    assert.deepEqual(missingRequiredEnvKeys(contents), []);
  });

  it("requires DATABASE_URL when bundled password is also missing", () => {
    const contents = [
      "BETTER_AUTH_SECRET=ci-boot-check-secret-32chars-min!",
      "GITZMO_UPDATER_TOKEN=token-value-here-16",
      "GITZMO_GIT_SHA=abcdefabcdefabcdefabcdefabcdefabcdefabcd",
    ].join("\n");
    assert.deepEqual(missingRequiredEnvKeys(contents), ["DATABASE_URL"]);
  });
});

describe("upsertEnvValues", () => {
  it("updates existing keys and appends missing ones with safe quoting", () => {
    const input = "FOO=1\nDATABASE_URL=postgres://old\n";
    const out = upsertEnvValues(input, {
      DATABASE_URL: "postgres://user:secret@host/db",
      COMPOSE_PROFILES: "with-postgres",
    });
    assert.equal(
      out,
      'FOO=1\nDATABASE_URL="postgres://user:secret@host/db"\nCOMPOSE_PROFILES="with-postgres"\n',
    );
  });

  it("rejects control characters and escapes dollars", () => {
    assert.throws(
      () => upsertEnvValues("", { DATABASE_URL: "postgres://u:p@h/db\nEVIL=1" }),
      /control characters/,
    );
    const out = upsertEnvValues("", { TOKEN: "ab$cd" });
    assert.equal(out, 'TOKEN="ab\\$cd"\n');
  });
});

describe("writeEnvFileAtomic", () => {
  it("preserves existing ownership and mode before rename", () => {
    /** @type {Record<string, unknown>} */
    const files = {
      "/checkout/.env": { mode: 0o640, uid: 1000, gid: 1000, body: "OLD=1\n" },
    };
    /** @type {string | undefined} */
    let renamedFrom;
    /** @type {string | undefined} */
    let renamedTo;
    /** @type {{ uid?: number; gid?: number; path?: string }} */
    let chownCall = {};

    writeEnvFileAtomic("/checkout/.env", "NEW=1\n", {
      dirname: (p) => p.slice(0, p.lastIndexOf("/")) || "/",
      join: (...parts) => parts.join("/").replace(/\/+/g, "/"),
      existsSync: (p) => Boolean(files[p]),
      statSync: (p) => {
        const file = files[p];
        if (!file) throw new Error(`ENOENT ${p}`);
        return { mode: 0o100000 | file.mode, uid: file.uid, gid: file.gid };
      },
      openSync: (p, _flags, mode) => {
        files[p] = { mode, uid: 0, gid: 0, body: "", fd: 7 };
        return 7;
      },
      writeSync: (fd, body) => {
        const entry = Object.values(files).find((f) => f && f.fd === fd);
        if (entry) entry.body = String(body);
      },
      fsyncSync: () => undefined,
      fchownSync: (fd, uid, gid) => {
        chownCall = { uid, gid, path: "fd" };
        const entry = Object.values(files).find((f) => f && f.fd === fd);
        if (entry) {
          entry.uid = uid;
          entry.gid = gid;
        }
      },
      closeSync: (fd) => {
        const entry = Object.values(files).find((f) => f && f.fd === fd);
        if (entry) delete entry.fd;
      },
      renameSync: (from, to) => {
        renamedFrom = from;
        renamedTo = to;
        files[to] = files[from];
        delete files[from];
      },
      unlinkSync: (p) => {
        delete files[p];
      },
      chmodSync: (p, mode) => {
        if (files[p]) files[p].mode = mode;
      },
    });

    assert.equal(chownCall.uid, 1000);
    assert.equal(chownCall.gid, 1000);
    assert.ok(renamedFrom && String(renamedFrom).includes(".tmp"));
    assert.equal(renamedTo, "/checkout/.env");
    assert.equal(files["/checkout/.env"].mode, 0o640);
    assert.equal(files["/checkout/.env"].uid, 1000);
    assert.equal(files["/checkout/.env"].gid, 1000);
    assert.equal(files["/checkout/.env"].body, "NEW=1\n");
  });
});

describe("composeReportedUnsetVariables", () => {
  it("detects Compose unset-variable warnings", () => {
    assert.equal(
      composeReportedUnsetVariables(
        'time="..." level=warning msg="The \\"DATABASE_URL\\" variable is not set. Defaulting to a blank string."',
      ),
      true,
    );
    assert.equal(composeReportedUnsetVariables("config is valid"), false);
  });
});

describe("hostMountMissingMessage", () => {
  it("tells operators to recreate the updater with the host path", () => {
    const message = hostMountMissingMessage("/Users/me/gitzmo");
    assert.match(message, /\/Users\/me\/gitzmo/);
    assert.match(message, /GITZMO_HOST_PROJECT_DIR/);
    assert.match(message, /up -d --build updater/);
    assert.equal(message.includes("\u2014"), false);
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
