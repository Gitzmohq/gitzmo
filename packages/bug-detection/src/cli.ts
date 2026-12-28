#!/usr/bin/env node
/**
 * Minimal CI/CLI helper for bug detection.
 * Usage:
 *   gitzmo-bugs list  --api-url URL --api-key KEY [--repo-id ID]
 *   gitzmo-bugs check --api-url URL --api-key KEY [--repo-id ID]
 */

export {};

type Args = {
  command: "list" | "check" | "help";
  apiUrl?: string;
  apiKey?: string;
  repoId?: string;
  status?: string;
};

function parseArgs(argv: string[]): Args {
  const [commandRaw, ...rest] = argv;
  const command =
    commandRaw === "list" || commandRaw === "check" || commandRaw === "help" ? commandRaw : "help";
  const out: Args = { command };
  for (let i = 0; i < rest.length; i += 1) {
    const key = rest[i];
    const value = rest[i + 1];
    if (key === "--api-url" && value) {
      out.apiUrl = value;
      i += 1;
    } else if (key === "--api-key" && value) {
      out.apiKey = value;
      i += 1;
    } else if (key === "--repo-id" && value) {
      out.repoId = value;
      i += 1;
    } else if (key === "--status" && value) {
      out.status = value;
      i += 1;
    }
  }
  return out;
}

function usage(): string {
  return [
    "gitzmo-bugs list|check --api-url URL --api-key KEY [--repo-id ID] [--status STATUS]",
    "",
    "check exits 1 when open critical or high findings exist.",
  ].join("\n");
}

async function fetchBugs(args: Args): Promise<{
  bugs: Array<{ severity: string; status: string; title: string; slug: string }>;
}> {
  if (!args.apiUrl || !args.apiKey) {
    throw new Error(" --api-url and --api-key are required");
  }
  const url = new URL("/v1/bugs.json", args.apiUrl.replace(/\/$/, ""));
  if (args.repoId) url.searchParams.set("repoId", args.repoId);
  if (args.status) url.searchParams.set("status", args.status);

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${args.apiKey}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${await response.text()}`);
  }
  return (await response.json()) as {
    bugs: Array<{ severity: string; status: string; title: string; slug: string }>;
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === "help") {
    console.log(usage());
    process.exit(0);
  }

  try {
    const data = await fetchBugs(args);
    if (args.command === "list") {
      console.log(JSON.stringify(data, null, 2));
      process.exit(0);
    }

    const blocking = data.bugs.filter(
      (bug) => bug.status === "open" && (bug.severity === "critical" || bug.severity === "high"),
    );
    if (blocking.length > 0) {
      console.error(
        `Found ${blocking.length} open critical/high bug(s): ${blocking
          .map((bug) => bug.slug)
          .join(", ")}`,
      );
      process.exit(1);
    }
    console.log("No open critical or high bugs.");
    process.exit(0);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
}

await main();
