import { Button } from "@ui-sdk/react/button";
import { authClient } from "#/lib/auth-browser";

export function SignInActions(props: {
  configured: boolean;
  githubOAuth: boolean;
  callbackURL?: string;
}) {
  return (
    <Button
      className="sdk-button auth-cta"
      disabled={!props.configured || !props.githubOAuth}
      onClick={() => {
        void authClient.signIn.social({
          provider: "github",
          callbackURL: props.callbackURL || "/onboarding",
        });
      }}
    >
      Continue with GitHub
    </Button>
  );
}
