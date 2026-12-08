/**
 * Vercel AI SDK integration for Gitzmo (BYOK per org).
 * API keys must be decrypted by the caller and never logged or returned to clients.
 */
export {
  chunkDiffFiles,
  type DiffFile,
  formatDiffChunk,
} from "./chunk";
export {
  DEFAULT_IGNORE_PATHS,
  filterIgnoredFiles,
  globToRegExp,
  pathMatchesAnyGlob,
} from "./globs";
export { outcomeFromFindings } from "./outcome";
export {
  createLanguageModel,
  isAiProviderId,
  PROVIDER_LABELS,
  SUGGESTED_MODELS,
} from "./providers";
export {
  createAiPort,
  createUnimplementedAiPort,
  reviewDiffWithCredentials,
} from "./review";
export {
  type AiConnectionTestResult,
  sanitizeAiError,
  testAiConnection,
} from "./test-connection";
export {
  type AiPort,
  type AiProviderId,
  aiProviderIds,
  type FindingSeverity,
  findingSeveritySchema,
  type OrgAiCredentials,
  type ReviewDiffInput,
  type ReviewDiffResult,
  type ReviewFinding,
  reviewDiffInputSchema,
  reviewDiffResultSchema,
  reviewFindingSchema,
  type StrictnessLevel,
  strictnessLevels,
} from "./types";
