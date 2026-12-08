const SENSITIVE_KEY =
  /^(?:.*(?:token|secret|password|passwd|authorization|cookie|set-cookie|api[_-]?key|private[_-]?key|bearer|session|params).*)$/i;

const SENSITIVE_INLINE =
  /((?:authorization|cookie|set-cookie|token|password|secret|api[_-]?key)\s*[:=]\s*)(Bearer\s+\S+|"[^"]*"|'[^']*'|[^\s,;]+)/gi;

const PARAMS_LINE = /^params:\s*.+$/gim;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key);
}

export function redactSensitiveString(value: string): string {
  return value.replace(PARAMS_LINE, "params: [REDACTED]").replace(SENSITIVE_INLINE, "$1[REDACTED]");
}

export function redactValue(value: unknown, keyHint?: string): unknown {
  if (keyHint && isSensitiveKey(keyHint)) return "[REDACTED]";
  if (value == null) return value;
  if (typeof value === "string") return redactSensitiveString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    if (keyHint && isSensitiveKey(keyHint)) return "[REDACTED]";
    return value.map((item) => redactValue(item));
  }
  if (value instanceof Error || isErrorLike(value)) {
    return sanitizeErrorForLog(value);
  }
  if (typeof value === "object") {
    return redactFields(value as Record<string, unknown>);
  }
  return value;
}

export function redactFields(
  fields?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!fields) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] = redactValue(value, key);
  }
  return out;
}

function isErrorLike(value: unknown): value is {
  name?: string;
  message?: string;
  stack?: string;
  query?: string;
  params?: unknown;
  cause?: unknown;
} {
  return Boolean(value && typeof value === "object" && ("message" in value || "query" in value));
}

/**
 * Safe-to-log shape for Errors / DrizzleQueryError.
 * Strips query params (session tokens often land there) and nested secrets.
 */
export function sanitizeErrorForLog(error: unknown): Record<string, unknown> {
  if (error == null) return { message: String(error) };
  if (typeof error === "string") return { message: redactSensitiveString(error) };

  if (!isErrorLike(error)) {
    return { value: redactValue(error) };
  }

  const out: Record<string, unknown> = {
    name: error.name ?? "Error",
    message: redactSensitiveString(String(error.message ?? error)),
  };

  if ("query" in error && typeof error.query === "string") {
    out.query = error.query;
    out.params = "[REDACTED]";
    // Rebuild a redacted message even if the original already embedded params.
    out.message = `Failed query: ${error.query}\nparams: [REDACTED]`;
  }

  if (error.cause !== undefined) {
    out.cause = sanitizeErrorForLog(error.cause);
  }

  return out;
}

/** Better Auth `logger.log` adapter that never prints tokens/params. */
export function createRedactingAuthLogHandler(service = "auth") {
  return (level: string, message: string, ...args: unknown[]) => {
    const safeMessage = redactSensitiveString(message);
    const safeArgs = args.map((arg) => redactValue(arg));
    const line = JSON.stringify({
      level,
      service,
      msg: safeMessage,
      args: safeArgs,
      time: new Date().toISOString(),
    });
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  };
}
