export { type HandleMcpRequestOptions, handleMcpRequest } from "./http";
export {
  API_KEY_PREFIX,
  type AuthenticatedApiKey,
  authenticateApiKey,
  createOrgApiKey,
  extractBearerOrApiKey,
  generateOrgApiKey,
  hashApiKey,
  listOrgApiKeys,
  type OrgApiKeyMetadata,
  type OrgApiKeyRecord,
  parseApiKeyMetadata,
  revokeOrgApiKey,
} from "./keys";
export { type CreateMcpServerOptions, createGitzmoMcpServer } from "./server";
export { mcpSetupSnippets } from "./snippets";
export {
  getBlastRadius,
  getCodeHotspots,
  getFileDependencies,
  getRepoArchitecture,
  getReviewAnalytics,
  listRepos,
  type McpToolContext,
  type ReadToolName,
  readTools,
} from "./tools";

/** @deprecated Prefer authorize checks in tool handlers; kept for /v1/meta compatibility. */
export function canUseReadTool(principal: { orgId: string; roles?: string[] }): boolean {
  return Boolean(principal.orgId);
}
