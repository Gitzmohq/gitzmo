import { useNavigate, useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { useState } from "react";
import { getAppBootstrap } from "#/lib/app-bootstrap.functions";
import { authClient } from "#/lib/auth-browser";
import { navigatePostAuthDestination, preparePostAuthNavigation } from "#/lib/post-auth-navigation";

export function InviteActions(props: { invitationId: string }) {
  const navigate = useNavigate();
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <>
      <div className="button-row">
        <Button
          className="sdk-button"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() => {
            void (async () => {
              setMessage(null);
              setPending(true);
              try {
                const result = await authClient.organization.acceptInvitation({
                  invitationId: props.invitationId,
                });
                if (result.error) {
                  setMessage(result.error.message || "Could not accept invitation");
                  setPending(false);
                  return;
                }
                const prepared = await preparePostAuthNavigation({
                  fetchBootstrap: () => getAppBootstrap(),
                  invalidateRouter: () => router.invalidate(),
                });
                await navigatePostAuthDestination(
                  navigate as (opts: never) => Promise<unknown> | unknown,
                  prepared.destination,
                );
              } catch (err) {
                setMessage(err instanceof Error ? err.message : "Could not accept invitation");
                setPending(false);
              }
            })();
          }}
        >
          {pending ? "Continuing..." : "Accept invitation"}
        </Button>
        <Button
          className="sdk-button secondary"
          disabled={pending}
          onClick={() => {
            void (async () => {
              setMessage(null);
              setPending(true);
              try {
                const result = await authClient.organization.rejectInvitation({
                  invitationId: props.invitationId,
                });
                if (result.error) {
                  setMessage(result.error.message || "Could not decline invitation");
                  return;
                }
                setMessage("Invitation declined");
              } catch (err) {
                setMessage(err instanceof Error ? err.message : "Could not decline invitation");
              } finally {
                setPending(false);
              }
            })();
          }}
        >
          Decline
        </Button>
      </div>
      {message ? (
        <p role="status" className="muted">
          {message}
        </p>
      ) : null}
    </>
  );
}
