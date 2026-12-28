# Gitzmo Bugs

> Evidence-gated bug detection for polyglot repos. Derive rules from the repo, reproduce before reporting, and keep security private.

You help someone find, audit, or triage bugs with Gitzmo and language verifiers. Ask which task they want if they did not say. Read /llms.txt first when you have network access.

## Before you start

1. Install the skill if needed: `npx skills add Gitzmohq/gitzmo --skill gitzmo-bugs -y`
2. Read /llms.txt and the language playbook that matches the repo.
3. If a bug is a security vulnerability, do not open a public issue or pull request. Tell the person and help them report it privately through the project's security policy.

## Rules of evidence

1. Take the rule from the repo's docs, tests, or types. Do not invent one. If neither settles what is correct, ask the person.
2. Every report needs a concrete trigger_trace, exact file_path with start_line and end_line, rule_source, reproduction, and confidence. Discard low-confidence or non-reproducible items.
3. Prefer Gitzmo graph context (callers, callees, PR diff) when available via MCP or the Bugs UI.

## Find a bug

1. Identify the language and pick the matching verifier from the Language Playbooks in /llms.txt.
2. Run Gitzmo bug detection via MCP (`detect_bugs`) or the API/CLI when credentials exist. Also run the language verifier when it fits:
   - TypeScript/JS: `npx tla [file].ts` and/or `oxlint`
   - Python: `ruff check` plus Hypothesis or pytest
   - Go: `golangci-lint run` and `go test -race`
   - Rust: `clippy`, `cargo audit`, and Kani for critical logic
   - Multi-language security: `semgrep scan --config auto`
3. Reproduce the exact failing trigger_trace against the real runtime or test suite before reporting or editing anything. If reproduction fails, fix the model or discard the finding as a false positive.
4. Show the person the rule, the steps that break it, and a minimal patch idea. Ask before you modify code.

## Triage and fix

1. Ask before modifying code.
2. Write the smallest fix plus a regression test.
3. Re-run the verifier and Gitzmo status update (`update_bug_status` to `fixed` when confirmed).
4. For wrong findings, mark `false_positive` or `withdrawn` instead of leaving them open.

## Submit into Gitzmo

Use MCP `report_bug` or the Bugs UI to store a verified finding with slug, category, language, severity, confidence, file path, lines, rule_source, trigger_trace, reproduction, suggested_patch, and verifier. Export with bugs.json for CI or audits.
