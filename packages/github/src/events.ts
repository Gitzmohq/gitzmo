/** Events the Gitzmo Bot GitHub App must subscribe to. */
export const GITHUB_WEBHOOK_EVENTS = [
  "installation",
  "installation_repositories",
  "repository",
  "pull_request",
  "pull_request_review",
  "pull_request_review_comment",
  "issue_comment",
  "push",
  "check_run",
  "check_suite",
  "workflow_run",
] as const;

export type GithubWebhookEvent = (typeof GITHUB_WEBHOOK_EVENTS)[number];

export function isSupportedWebhookEvent(event: string): event is GithubWebhookEvent {
  return (GITHUB_WEBHOOK_EVENTS as readonly string[]).includes(event);
}
