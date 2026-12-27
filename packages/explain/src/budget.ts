import {
  DEFAULT_EXPLAIN_DAILY_TOKEN_LIMIT,
  EXPLAIN_DAILY_TOKEN_LIMIT_ENV,
} from "./constants";

export class ExplainBudgetExceededError extends Error {
  readonly code = "EXPLAIN_BUDGET_EXCEEDED" as const;
  readonly limit: number;
  readonly used: number;

  constructor(options: { limit: number; used: number }) {
    super(
      `Daily AI explanation token budget exceeded (${options.used.toLocaleString()} / ${options.limit.toLocaleString()} tokens). Try again tomorrow, or raise ${EXPLAIN_DAILY_TOKEN_LIMIT_ENV}.`,
    );
    this.name = "ExplainBudgetExceededError";
    this.limit = options.limit;
    this.used = options.used;
  }
}

export function readExplainDailyTokenLimit(
  env: NodeJS.Dict<string> = process.env,
): number {
  const raw = env[EXPLAIN_DAILY_TOKEN_LIMIT_ENV];
  if (!raw?.trim()) return DEFAULT_EXPLAIN_DAILY_TOKEN_LIMIT;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_EXPLAIN_DAILY_TOKEN_LIMIT;
  }
  return parsed;
}

export function assertWithinTokenBudget(options: {
  usedToday: number;
  estimatedAdditional?: number;
  limit?: number;
}): void {
  const limit = options.limit ?? readExplainDailyTokenLimit();
  const projected = options.usedToday + (options.estimatedAdditional ?? 0);
  if (projected > limit) {
    throw new ExplainBudgetExceededError({ limit, used: options.usedToday });
  }
}
