import { authClient } from "#/lib/auth-browser";

export function SignOutButton() {
  return (
    <button
      type="button"
      className="text-button"
      onClick={() => {
        void authClient.signOut({
          fetchOptions: {
            onSuccess: () => {
              window.location.href = "/sign-in";
            },
          },
        });
      }}
    >
      Sign out
    </button>
  );
}
