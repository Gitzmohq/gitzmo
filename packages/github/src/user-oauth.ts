const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";

export function githubConnectCallbackPath() {
  return "/github/connect/callback";
}

export function githubConnectRedirectUri(appBaseURL: string) {
  return `${appBaseURL.replace(/\/$/, "")}${githubConnectCallbackPath()}`;
}

/** GitHub App user-to-server authorization URL. Does not create a Gitzmo session. */
export function githubAppUserAuthorizeUrl(options: {
  clientId: string;
  redirectUri: string;
  state: string;
}) {
  const url = new URL(GITHUB_AUTHORIZE_URL);
  url.searchParams.set("client_id", options.clientId);
  url.searchParams.set("redirect_uri", options.redirectUri);
  url.searchParams.set("state", options.state);
  return url.toString();
}

export async function exchangeGitHubUserCode(options: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<{ accessToken: string; expiresIn?: number }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(GITHUB_TOKEN_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: options.clientId,
      client_secret: options.clientSecret,
      code: options.code,
      redirect_uri: options.redirectUri,
    }),
  });

  if (!response.ok) {
    throw new Error("GitHub authorization failed");
  }

  const body = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!body.access_token) {
    throw new Error(
      body.error ? `GitHub authorization failed: ${body.error}` : "GitHub authorization failed",
    );
  }
  return { accessToken: body.access_token, expiresIn: body.expires_in };
}
