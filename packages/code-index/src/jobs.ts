import type { KeyEncryptionKey } from "@gitzmo/crypto";
import type { Database } from "@gitzmo/db";
import type { GitHubAppConfig } from "@gitzmo/github";
import { codeIndexPayloadSchema } from "@gitzmo/jobs";
import { indexRepository } from "./index-repo";

export {
  type CodeIndexPayload,
  codeIndexPayloadSchema,
} from "@gitzmo/jobs";

export type CodeIndexJobContext = {
  db: Database;
  payload: unknown;
  config?: GitHubAppConfig | null;
  kek?: KeyEncryptionKey | null;
};

export async function runCodeIndexJob(options: CodeIndexJobContext) {
  const payload = codeIndexPayloadSchema.parse(options.payload);
  const result = await indexRepository({
    db: options.db,
    orgId: payload.orgId,
    repoId: payload.repoId,
    commitSha: payload.commitSha,
    force: payload.force || payload.trigger === "manual",
    config: options.config,
    kek: options.kek,
  });
  return {
    orgId: payload.orgId,
    repoId: payload.repoId,
    trigger: payload.trigger,
    ...result,
  };
}

export async function handleCodeIndexJob(name: string, options: CodeIndexJobContext) {
  if (name === "code.index") return runCodeIndexJob(options);
  throw new Error(`Unknown code index job: ${name}`);
}
