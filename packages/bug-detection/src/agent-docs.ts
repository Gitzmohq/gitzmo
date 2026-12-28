/**
 * Agent-facing Markdown and llms.txt content served by the web app.
 * Keep under 8k tokens and follow llms.txt v2.1 (H1, blockquote, ## sections, - [Title](url): desc).
 */

const DOC_PATHS = [
  "bug-detection.md",
  "bugs-workflow.md",
  "mcp-bugs.md",
  "ci-bugs.md",
  "languages/typescript.md",
  "languages/python.md",
  "languages/go.md",
  "languages/rust.md",
  "languages/sql.md",
] as const;

export type AgentDocPath = (typeof DOC_PATHS)[number];

export const AGENT_DOC_PATHS: readonly AgentDocPath[] = DOC_PATHS;

export function isAgentDocPath(path: string): path is AgentDocPath {
  return (DOC_PATHS as readonly string[]).includes(path);
}

export function getLlmsTxt(baseUrl = ""): string {
  const root = baseUrl.replace(/\/$/, "");
  const u = (path: string) => `${root}${path}`;

  return `# Gitzmo

> Gitzmo is an open-source GitHub App for polyglot code intelligence and evidence-gated bug detection. It indexes dependency graphs, runs BYOK AI scans, and unifies verified findings from language verifiers into one org-scoped index.

## Skill

Install the Gitzmo bugs skill before you hunt or triage bugs. It tells you how to derive rules, run verifiers, reproduce failures, and keep security private.

\`\`\`shell
npx skills add Gitzmohq/gitzmo --skill gitzmo-bugs -y
\`\`\`

Then follow the skill. If the install fails, read ${u("/SKILL.md")} and follow it.

## Overview

- [README](${u("/docs/bug-detection.md")}): What Gitzmo bug detection checks, what it skips, and how graph context feeds the evidence gate.
- [Bugs workflow](${u("/docs/bugs-workflow.md")}): Find, audit, triage, and export bugs with MCP, API, CLI, and the Bugs UI.
- [bugs.json schema](${u("/bugs.json")}): Machine-readable export shape for org and repo bug indexes.

## Bug Detection

- [MCP bugs tools](${u("/docs/mcp-bugs.md")}): detect_bugs, list_bugs, get_bug, report_bug, and update_bug_status over authenticated Streamable HTTP MCP.
- [CI bugs](${u("/docs/ci-bugs.md")}): Run gitzmo-bugs check in continuous integration and fail on open critical or high findings.

## Language Playbooks

- [TypeScript and JavaScript](${u("/docs/languages/typescript.md")}): Use Gitzmo graph AI plus tla-ts formal checking and oxlint type-aware linting.
- [Python](${u("/docs/languages/python.md")}): Pair Gitzmo findings with ruff static checks and Hypothesis or pytest reproduction.
- [Go](${u("/docs/languages/go.md")}): Combine golangci-lint (errcheck, gosec, staticcheck) with go test -race.
- [Rust](${u("/docs/languages/rust.md")}): Use clippy, cargo-audit, and Kani for unsafe or critical logic.
- [SQL and Postgres RLS](${u("/docs/languages/sql.md")}): Check auth_rls and query invariants with Gitzmo and Semgrep rules where available.

## Companion verifiers

- [TLA-ts llms.txt](https://tla-ts.com/llms.txt): Formally verify TypeScript by transpiling to TLA+ and model checking.
- [Oxlint llms.txt](https://oxc.rs/llms.txt): Fast type-aware JavaScript and TypeScript linting.
- [Ruff llms.txt](https://docs.astral.sh/ruff/llms.txt): Fast Python linting and formatting for bug-oriented rules.
- [Semgrep llms.txt](https://semgrep.dev/llms.txt): Multi-language SAST and security rule scanning.
`;
}

export function getSkillMd(): string {
  return `# Gitzmo Bugs

> Evidence-gated bug detection for polyglot repos. Derive rules from the repo, reproduce before reporting, and keep security private.

You help someone find, audit, or triage bugs with Gitzmo and language verifiers. Ask which task they want if they did not say. Read /llms.txt first when you have network access.

## Before you start

1. Install the skill if needed: \`npx skills add Gitzmohq/gitzmo --skill gitzmo-bugs -y\`
2. Read /llms.txt and the language playbook that matches the repo.
3. If a bug is a security vulnerability, do not open a public issue or pull request. Tell the person and help them report it privately through the project's security policy.

## Rules of evidence

1. Take the rule from the repo's docs, tests, or types. Do not invent one. If neither settles what is correct, ask the person.
2. Every report needs a concrete trigger_trace, exact file_path with start_line and end_line, rule_source, reproduction, and confidence. Discard low-confidence or non-reproducible items.
3. Prefer Gitzmo graph context (callers, callees, PR diff) when available via MCP or the Bugs UI.

## Find a bug

1. Identify the language and pick the matching verifier from the Language Playbooks in /llms.txt.
2. Run Gitzmo bug detection via MCP (\`detect_bugs\`) or the API/CLI when credentials exist. Also run the language verifier when it fits:
   - TypeScript/JS: \`npx tla [file].ts\` and/or \`oxlint\`
   - Python: \`ruff check\` plus Hypothesis or pytest
   - Go: \`golangci-lint run\` and \`go test -race\`
   - Rust: \`clippy\`, \`cargo audit\`, and Kani for critical logic
   - Multi-language security: \`semgrep scan --config auto\`
3. Reproduce the exact failing trigger_trace against the real runtime or test suite before reporting or editing anything. If reproduction fails, fix the model or discard the finding as a false positive.
4. Show the person the rule, the steps that break it, and a minimal patch idea. Ask before you modify code.

## Triage and fix

1. Ask before modifying code.
2. Write the smallest fix plus a regression test.
3. Re-run the verifier and Gitzmo status update (\`update_bug_status\` to \`fixed\` when confirmed).
4. For wrong findings, mark \`false_positive\` or \`withdrawn\` instead of leaving them open.

## Submit into Gitzmo

Use MCP \`report_bug\` or the Bugs UI to store a verified finding with slug, category, language, severity, confidence, file path, lines, rule_source, trigger_trace, reproduction, suggested_patch, and verifier. Export with bugs.json for CI or audits.
`;
}

export function getBugsJsonExample(): string {
  return `${JSON.stringify(
    {
      version: 1,
      generatedAt: "1970-01-01T00:00:00.000Z",
      note: "Authenticated org/repo exports come from MCP list_bugs, the Bugs UI export, or GET /v1/bugs.json with an org API key. This public file documents the schema.",
      bugs: [
        {
          slug: "example-null-deref-on-empty-session",
          title: "Null deref when session is missing",
          summary: "Handler reads session.user without a null check after optional auth.",
          category: "null_deref",
          language: "typescript",
          severity: "high",
          confidence: 82,
          file: "apps/api/src/handlers/session.ts",
          startLine: 40,
          endLine: 48,
          ruleSource: "tests",
          triggerTrace:
            "1) Call GET /v1/me without a session cookie. 2) Handler loads optional session as null. 3) Access session.user.id throws.",
          reproduction: "curl -i http://localhost:8787/v1/me",
          suggestedPatch: "Return 401 when session is null before reading user fields.",
          status: "open",
          verifier: "gitzmo-graph-ai",
          commitSha: null,
          branch: null,
          createdAt: "1970-01-01T00:00:00.000Z",
          updatedAt: "1970-01-01T00:00:00.000Z",
          resolvedAt: null,
        },
      ],
    },
    null,
    2,
  )}\n`;
}

const DOCS: Record<AgentDocPath, string> = {
  "bug-detection.md": `# Bug detection

> Graph-backed, evidence-gated bug findings for polyglot repositories.

Gitzmo bug detection uses the code index dependency graph (and PR diffs when present) plus BYOK AI to hunt for concrete bugs. It is not a style linter.

## What it checks

- Race conditions and check-then-act interleavings
- Null or undefined dereferences on real paths
- Auth and Postgres RLS gaps
- Resource leaks
- State invariant breaks
- Logic errors grounded in docs, tests, or types
- Security issues with a reproducible trigger

## Evidence gate

Every retained finding must include:

- \`trigger_trace\`: concrete steps, inputs, or interleaving
- \`file_path\` with \`start_line\` and \`end_line\`
- \`rule_source\`: docs, tests, types, or code_contract
- \`confidence\` of at least 60
- \`reproduction\`: minimal command or snippet

Low-confidence or non-reproducible items are filtered out before storage.

## How to run

1. Enable the \`bug-detection\` feature (\`pnpm features --features bug-detection -y\`).
2. Apply migration \`0011_bug_detection\`.
3. Configure an org AI key (Settings → AI).
4. Index the repository, then open the Bugs tab or call MCP \`detect_bugs\`.

External verifiers (tla-ts, ruff, oxlint, semgrep, golangci-lint, kani) can submit findings through \`report_bug\` so one index holds verified bugs.
`,

  "bugs-workflow.md": `# Bugs workflow

> Find, audit, triage, and export bugs.

## Find

1. Derive the rule from docs, tests, or types.
2. Run \`detect_bugs\` (MCP) or **Run bug scan** in the Bugs UI.
3. Run the language verifier from the Language Playbooks.
4. Reproduce the trigger_trace on the real runtime or tests.

## Audit

1. Open the finding in the Bugs UI or \`get_bug\`.
2. Confirm the rule still matches docs/tests.
3. Re-run reproduction. If it fails, mark \`false_positive\`.

## Triage

Statuses: \`open\`, \`confirmed\`, \`fixed\`, \`false_positive\`, \`withdrawn\`.

Use one-click triage in the UI or MCP \`update_bug_status\`.

## Export

- UI / MCP: machine-readable list matching \`/bugs.json\`
- Authenticated API: \`GET /v1/bugs.json?repoId=...\` with org API key
- Public \`/bugs.json\` documents the schema for agents

## Agent prompt

Paste this into Cursor, Claude Code, or Codex:

\`\`\`text
Read https://<your-gitzmo-host>/llms.txt and install the gitzmo-bugs skill.
Verify this repository for concrete, reproducible bugs. Derive rules only from
docs, tests, or types. Reproduce every trigger_trace before reporting. Keep
security vulnerabilities private. Ask before editing code.
\`\`\`
`,

  "mcp-bugs.md": `# MCP bugs tools

> Authenticated Streamable HTTP tools for bug detection.

Connect with an org API key (\`gz_\` prefix) at \`{API_URL}/mcp\`.

## Tools

- \`detect_bugs\`: enqueue or run a scan for a repo (PR, paths, or snapshot scope)
- \`list_bugs\`: filter by repo, language, severity, category, status, verifier
- \`get_bug\`: fetch one finding by id or slug
- \`report_bug\`: submit a verified finding from an external verifier
- \`update_bug_status\`: set open, confirmed, fixed, false_positive, or withdrawn

All tools run under forced org RLS (\`withOrgRls\` / \`forOrg\`).
`,

  "ci-bugs.md": `# CI bugs

> Fail the build on open critical or high findings.

## CLI

\`\`\`shell
# List findings (JSON)
pnpm --filter @gitzmo/bug-detection exec node --import tsx src/cli.ts list \\
  --api-url "$GITZMO_API_URL" --api-key "$GITZMO_API_KEY" --repo-id "$REPO_ID"

# Nonzero exit when open critical/high findings exist
pnpm --filter @gitzmo/bug-detection exec node --import tsx src/cli.ts check \\
  --api-url "$GITZMO_API_URL" --api-key "$GITZMO_API_KEY" --repo-id "$REPO_ID"
\`\`\`

Exit codes: \`0\` clean, \`1\` open critical/high findings, \`2\` usage or API error.

## GitHub Actions sketch

\`\`\`yaml
- name: Gitzmo bug check
  env:
    GITZMO_API_URL: \${{ secrets.GITZMO_API_URL }}
    GITZMO_API_KEY: \${{ secrets.GITZMO_API_KEY }}
    REPO_ID: \${{ vars.GITZMO_REPO_ID }}
  run: pnpm --filter @gitzmo/bug-detection exec node --import tsx src/cli.ts check --api-url "$GITZMO_API_URL" --api-key "$GITZMO_API_KEY" --repo-id "$REPO_ID"
\`\`\`
`,

  "languages/typescript.md": `# TypeScript and JavaScript playbook

> Combine Gitzmo graph AI with formal and lint verifiers.

## Gitzmo

Run \`detect_bugs\` on PR diffs or indexed snapshots. Prefer findings tied to tests or type contracts.

## TLA-ts

Formal state-machine model checking for TypeScript.

- Agent entry: https://tla-ts.com/llms.txt
- CLI: \`npx tla [file].ts\`
- Use when concurrency, interleavings, or invariants matter

## Oxlint

Fast type-aware linting.

- Agent entry: https://oxc.rs/llms.txt
- Focus on correctness rules, not style-only noise

## Semgrep

Multi-language SAST: https://semgrep.dev/llms.txt
`,

  "languages/python.md": `# Python playbook

> Pair Gitzmo with ruff and property-based tests.

## Gitzmo

Scan Python paths in the index. Ground rules in pytest names and docstrings.

## Ruff

Fast static bug checks.

- Agent entry: https://docs.astral.sh/ruff/llms.txt
- \`ruff check\` for bug-oriented rules

## Reproduction

Use Hypothesis or pytest to replay the trigger_trace before reporting.
`,

  "languages/go.md": `# Go playbook

> Race detection and static analyzers with Gitzmo ingest.

## Gitzmo

Report findings with verifier \`golangci-lint\` when imported from CI.

## golangci-lint

Enable \`errcheck\`, \`gosec\`, and \`staticcheck\` for concrete bugs.

## Race detector

\`go test -race ./...\` for data races. Feed confirmed races into \`report_bug\`.
`,

  "languages/rust.md": `# Rust playbook

> Clippy, advisory audit, and bounded model checking.

## Gitzmo

Use graph context around unsafe blocks and critical modules.

## Clippy and cargo-audit

\`cargo clippy\` and \`cargo audit\` for correctness and known advisories.

## Kani

Bounded model checking for unsafe or critical logic. Submit confirmed Kani failures with verifier \`kani\`.
`,

  "languages/sql.md": `# SQL and Postgres RLS playbook

> Auth and row-level security invariants.

## Gitzmo

Category \`auth_rls\` targets missing tenant filters, FORCE RLS gaps, and policies that diverge from app \`forOrg\` checks.

## Semgrep

Use SQL-aware rules from https://semgrep.dev/llms.txt when available.

## Reproduction

Show the query or policy path that returns another tenant's rows, then mark severity accordingly.
`,
};

export function getAgentDoc(path: AgentDocPath): string {
  return DOCS[path];
}

export function listAgentDocPaths(): AgentDocPath[] {
  return [...DOC_PATHS];
}
