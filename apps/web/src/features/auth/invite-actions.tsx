import { Button } from "@ui-sdk/react/button";
import { useState, useTransition } from "react";
import { authClient } from "#/lib/auth-browser";

export function InviteActions(props: { invitationId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <div className="button-row">
        <Button
          className="sdk-button"
          disabled={pending}
          onClick={() => {
            setMessage(null);
            startTransition(async () => {
              const result = await authClient.organization.acceptInvitation({
                invitationId: props.invitationId,
              });
              if (result.error) {
                setMessage(result.error.message || "Could not accept invitation");
                return;
              }
              window.location.href = "/onboarding";
            });
          }}
        >
          Accept invitation
        </Button>
        <Button
          className="sdk-button secondary"
          disabled={pending}
          onClick={() => {
            setMessage(null);
            startTransition(async () => {
              const result = await authClient.organization.rejectInvitation({
                invitationId: props.invitationId,
              });
              if (result.error) {
                setMessage(result.error.message || "Could not decline invitation");
                return;
              }
              setMessage("Invitation declined");
            });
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
