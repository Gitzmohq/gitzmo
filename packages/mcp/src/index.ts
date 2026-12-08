import { authorize, type Principal } from "@gitzmo/auth";

/** MCP tool stubs that call packages/core with the same authorize() checks. */
export const readTools = [
  "list_repos",
  "list_prs",
  "get_pr",
  "get_pr_review",
  "get_ci_status",
  "get_changelog",
] as const;

export function canUseReadTool(principal: Principal) {
  return authorize(principal, { resource: "repo", action: "view" });
}
