import { generateText } from "ai";
import { createLanguageModel } from "./providers";
import type { OrgAiCredentials } from "./types";

export type AiConnectionTestResult = { ok: true } | { ok: false; error: string };

/**
 * Minimal provider call to verify BYOK credentials.
 * Never logs or returns the API key. Error messages are sanitized.
 */
export async function testAiConnection(
  credentials: OrgAiCredentials,
): Promise<AiConnectionTestResult> {
  try {
    const model = createLanguageModel(credentials);
    await generateText({
      model,
      prompt: "Reply with the single word: ok",
      maxOutputTokens: 8,
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: sanitizeAiError(error) };
  }
}

/** Strip secrets / key-shaped tokens from provider errors before storage or UI. */
export function sanitizeAiError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const scrubbed = raw
    // Common API key prefixes
    .replace(
      /\b(sk-[A-Za-z0-9_-]{8,}|sk-ant-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{8,})\b/g,
      "[redacted]",
    )
    // Bearer / Authorization values
    .replace(/(Authorization["']?\s*[:=]\s*["']?Bearer\s+)[^\s"']+/gi, "$1[redacted]")
    .replace(/(api[_-]?key["']?\s*[:=]\s*["']?)[^"'\s]+/gi, "$1[redacted]")
    .trim();
  const message = scrubbed || "Connection test failed";
  return message.slice(0, 500);
}
