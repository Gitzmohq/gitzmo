/**
 * Vercel AI SDK port stub.
 * All model calls go through this package once reviews/changelog/CI explanation land.
 */
export type AiProviderId = "openai" | "anthropic" | "google" | "openai-compatible";

export type AiPort = {
  reviewDiff: (input: unknown) => Promise<unknown>;
  explainFailure: (input: unknown) => Promise<unknown>;
  summarisePr: (input: unknown) => Promise<unknown>;
  draftEntry: (input: unknown) => Promise<unknown>;
};

export function createUnimplementedAiPort(): AiPort {
  const notReady = async () => {
    throw new Error("@gitzmo/ai is not implemented in this scaffold");
  };
  return {
    reviewDiff: notReady,
    explainFailure: notReady,
    summarisePr: notReady,
    draftEntry: notReady,
  };
}
