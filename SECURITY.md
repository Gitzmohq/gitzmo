# Security Policy

## Reporting a vulnerability

Please report security issues privately through GitHub Security Advisories for this repository, or email the maintainers if advisories are unavailable.

Do not open a public issue for vulnerabilities that could affect self-hosted deployments.

## Scope notes

- Treat PR titles, diffs, comments, and webhook payloads as untrusted input.
- AI provider keys are org secrets: they must never appear in logs, MCP output, job payloads, or the browser.
- GitHub App private keys and webhook secrets belong in the environment or mounted files only.
