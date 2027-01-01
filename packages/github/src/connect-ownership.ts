import { userCanAdministerInstallation } from "./app";

export const GITHUB_CONNECT_AUTH_REQUIRED =
  "GitHub authorization is required to connect this installation";
export const GITHUB_CONNECT_ADMIN_REQUIRED =
  "You must be able to administer this GitHub App installation";

export async function assertUserCanAdministerInstallation(options: {
  userAccessToken?: string | null;
  installationId: string | number;
  check?: typeof userCanAdministerInstallation;
}): Promise<{ accountLogin?: string; accountType?: string; accountId?: string }> {
  if (!options.userAccessToken) {
    throw new Error(GITHUB_CONNECT_AUTH_REQUIRED);
  }

  const check = options.check ?? userCanAdministerInstallation;
  let result: Awaited<ReturnType<typeof userCanAdministerInstallation>>;
  try {
    result = await check({
      userAccessToken: options.userAccessToken,
      installationId: options.installationId,
    });
  } catch {
    throw new Error(GITHUB_CONNECT_AUTH_REQUIRED);
  }

  if (!result.ok) {
    throw new Error(GITHUB_CONNECT_ADMIN_REQUIRED);
  }

  return {
    accountLogin: result.accountLogin,
    accountType: result.accountType,
    accountId: result.accountId,
  };
}
