import { isBotLogin, isGitzmoAiReviewer } from "./metrics";

export { isBotLogin, isGitzmoAiReviewer };

/** True when the login should be excluded from human contributor stats. */
export function isExcludedActor(login: string | null | undefined, appSlug?: string): boolean {
  return isBotLogin(login) || isGitzmoAiReviewer(login, appSlug);
}

export function filterHumanLogins(
  logins: Array<string | null | undefined>,
  appSlug?: string,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const login of logins) {
    if (!login || isExcludedActor(login, appSlug)) continue;
    const key = login.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(login);
  }
  return result;
}
