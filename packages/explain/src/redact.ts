/**
 * Redact common secret patterns from untrusted repository text before model calls.
 * Patterns are intentionally conservative (prefer false positives over leaking secrets).
 */

const SECRET_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  {
    name: "aws_access_key",
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
  },
  {
    name: "github_pat",
    regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
  },
  {
    name: "slack_token",
    regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  },
  {
    name: "private_key_block",
    regex:
      /-----BEGIN(?: RSA| OPENSSH| EC)? PRIVATE KEY-----[\s\S]*?-----END(?: RSA| OPENSSH| EC)? PRIVATE KEY-----/g,
  },
  {
    name: "generic_api_key_assignment",
    regex:
      /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|password|passwd|client[_-]?secret)\b\s*[:=]\s*['"`]?[^\s'"`]{8,}/gi,
  },
  {
    name: "bearer_header",
    regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  },
  {
    name: "connection_string_password",
    regex: /((?:postgres|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+):([^@\s/]+)@/gi,
  },
];

export function redactSecrets(text: string): { text: string; redactionCount: number } {
  let next = text;
  let redactionCount = 0;
  for (const pattern of SECRET_PATTERNS) {
    next = next.replace(pattern.regex, (_match, ...args) => {
      redactionCount += 1;
      if (pattern.name === "connection_string_password") {
        const userPart = typeof args[0] === "string" ? args[0] : "";
        return `${userPart}:[REDACTED]@`;
      }
      return `[REDACTED:${pattern.name}]`;
    });
  }
  return { text: next, redactionCount };
}
