/** Octokit factory and webhook helpers — stub for later wiring. */
export type GitHubAppConfig = {
  appId: string;
  privateKey: string;
  webhookSecret: string;
};

export function assertGitHubAppConfig(
  config: Partial<GitHubAppConfig>,
): asserts config is GitHubAppConfig {
  if (!config.appId || !config.privateKey || !config.webhookSecret) {
    throw new Error("GitHub App config is incomplete");
  }
}
