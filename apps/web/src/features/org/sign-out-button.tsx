import { authClient } from "#/lib/auth-browser";
import { clearRouteDataCache } from "#/lib/route-data-cache";

export function SignOutButton() {
  return (
    <button
      type="button"
      className="text-button"
      onClick={() => {
        clearRouteDataCache();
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
