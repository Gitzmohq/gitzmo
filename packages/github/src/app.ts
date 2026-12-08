import type { KeyEncryptionKey } from "@gitzmo/crypto";
import {
  decryptString,
  encryptString,
  parseEncryptedBlob,
  serializeEncryptedBlob,
} from "@gitzmo/crypto";
import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";

export type GitHubAppConfig = {
  appId: string;
  privateKey: string;
  webhookSecret: string;
  /** Public slug used in install URLs (default gitzmo-bot). */
  appSlug?: string;
};

export function assertGitHubAppConfig(
  config: Partial<GitHubAppConfig>,
): asserts config is GitHubAppConfig {
  if (!config.appId || !config.privateKey || !config.webhookSecret) {
    throw new Error("GitHub App config is incomplete");
  }
}

export function normalizePrivateKey(value: string) {
  return value.includes("\\n") ? value.replace(/\\n/g, "\n") : value;
}

export function createAppOctokit(config: GitHubAppConfig): Octokit {
  return new Octokit({
    authStrategy: createAppAuth,
    auth: {
      appId: config.appId,
      privateKey: normalizePrivateKey(config.privateKey),
    },
  });
}

export function createInstallationOctokit(
  config: GitHubAppConfig,
  installationId: number,
): Octokit {
  return new Octokit({
    authStrategy: createAppAuth,
    auth: {
      appId: config.appId,
      privateKey: normalizePrivateKey(config.privateKey),
      installationId,
    },
  });
}

export function createUserOctokit(userAccessToken: string): Octokit {
  return new Octokit({ auth: userAccessToken });
}

export type CachedInstallationToken = {
  token: string;
  expiresAt: Date;
};

export async function getInstallationToken(options: {
  config: GitHubAppConfig;
  installationId: string | number;
  cached?: {
    encryptedToken: string | null;
    tokenExpiresAt: Date | null;
    tokenKekId: string | null;
  };
  kek?: KeyEncryptionKey | null;
  skewMs?: number;
}): Promise<{
  token: string;
  expiresAt: Date;
  encrypted?: { blob: string; kekId: string; expiresAt: Date };
}> {
  const skewMs = options.skewMs ?? 60_000;
  const now = Date.now();
  if (
    options.cached?.encryptedToken &&
    options.cached.tokenExpiresAt &&
    options.cached.tokenExpiresAt.getTime() - skewMs > now &&
    options.kek
  ) {
    try {
      const blob = parseEncryptedBlob(options.cached.encryptedToken);
      const token = decryptString(blob, options.kek);
      return { token, expiresAt: options.cached.tokenExpiresAt };
    } catch {
      // Fall through and mint a fresh token.
    }
  }

  const auth = createAppAuth({
    appId: options.config.appId,
    privateKey: normalizePrivateKey(options.config.privateKey),
  });
  const result = await auth({
    type: "installation",
    installationId: Number(options.installationId),
  });
  const expiresAt = new Date(result.expiresAt);
  let encrypted: { blob: string; kekId: string; expiresAt: Date } | undefined;
  if (options.kek) {
    encrypted = {
      blob: serializeEncryptedBlob(encryptString(result.token, options.kek)),
      kekId: options.kek.id,
      expiresAt,
    };
  }
  return { token: result.token, expiresAt, encrypted };
}

export async function userCanAdministerInstallation(options: {
  userAccessToken: string;
  installationId: string | number;
}): Promise<{ ok: boolean; accountLogin?: string; accountType?: string; accountId?: string }> {
  const octokit = createUserOctokit(options.userAccessToken);
  const target = Number(options.installationId);

  for await (const response of octokit.paginate.iterator(
    octokit.rest.apps.listInstallationsForAuthenticatedUser,
    {
      per_page: 100,
    },
  )) {
    for (const installation of response.data) {
      if (installation.id === target) {
        return {
          ok: true,
          accountLogin:
            installation.account && "login" in installation.account
              ? installation.account.login
              : undefined,
          accountType:
            installation.account && "type" in installation.account
              ? String(installation.account.type)
              : undefined,
          accountId:
            installation.account && "id" in installation.account
              ? String(installation.account.id)
              : undefined,
        };
      }
    }
  }

  return { ok: false };
}

export async function getInstallationById(
  config: GitHubAppConfig,
  installationId: string | number,
) {
  const app = createAppOctokit(config);
  const { data } = await app.rest.apps.getInstallation({
    installation_id: Number(installationId),
  });
  return data;
}
