import type { GitHubAppConfig } from "./app";

/** Public slug used in install URLs and @mentions (e.g. gitzmo-bot, gitzmo-review). */
export function githubAppSlug(config: Pick<GitHubAppConfig, "appSlug"> | { appSlug?: string }) {
  return config.appSlug?.trim() || "gitzmo-bot";
}

/** GitHub login for comments authored by the App (`slug[bot]`). */
export function githubAppBotLogin(config: Pick<GitHubAppConfig, "appSlug"> | { appSlug?: string }) {
  return `${githubAppSlug(config)}[bot]`;
}

/** Mention token used in issue comments (`@slug`). */
export function githubAppMention(config: Pick<GitHubAppConfig, "appSlug"> | { appSlug?: string }) {
  return `@${githubAppSlug(config)}`;
}
