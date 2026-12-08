import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import type { AiProviderId, OrgAiCredentials } from "./types";
import { aiProviderIds } from "./types";

export function isAiProviderId(value: string): value is AiProviderId {
  return (aiProviderIds as readonly string[]).includes(value);
}

/** Build a Vercel AI SDK language model from decrypted org BYOK credentials. */
export function createLanguageModel(credentials: OrgAiCredentials): LanguageModel {
  const { provider, model, apiKey, baseUrl } = credentials;
  if (!apiKey?.trim()) {
    throw new Error("AI API key is required");
  }
  if (!model?.trim()) {
    throw new Error("AI model is required");
  }

  switch (provider) {
    case "openai": {
      const openai = createOpenAI({ apiKey });
      return openai(model);
    }
    case "openai-compatible": {
      const openai = createOpenAI({
        apiKey,
        baseURL: baseUrl?.trim() || undefined,
      });
      return openai(model);
    }
    case "anthropic": {
      const anthropic = createAnthropic({ apiKey });
      return anthropic(model);
    }
    case "google": {
      const google = createGoogleGenerativeAI({ apiKey });
      return google(model);
    }
    default: {
      const _exhaustive: never = provider;
      throw new Error(`Unsupported AI provider: ${_exhaustive}`);
    }
  }
}

export const PROVIDER_LABELS: Record<AiProviderId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google",
  "openai-compatible": "OpenAI-compatible",
};

export const SUGGESTED_MODELS: Record<AiProviderId, string[]> = {
  openai: ["gpt-4.1-mini", "gpt-4.1", "o4-mini"],
  anthropic: ["claude-sonnet-4-5", "claude-haiku-4-5"],
  google: ["gemini-2.5-flash", "gemini-2.5-pro"],
  "openai-compatible": ["gpt-4o-mini"],
};
