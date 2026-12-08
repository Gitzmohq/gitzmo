import { Button } from "@ui-sdk/react/button";
import { useState, useTransition } from "react";
import { authClient } from "#/lib/auth-browser";

export function GeneralForm(props: {
  organizationId: string;
  name: string;
  slug: string;
  canEdit: boolean;
}) {
  const [name, setName] = useState(props.name);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!props.canEdit) return;
        setMessage(null);
        startTransition(async () => {
          const result = await authClient.organization.update({
            data: { name },
            organizationId: props.organizationId,
          });
          if (result.error) {
            setMessage(result.error.message || "Update failed");
            return;
          }
          setMessage("Saved");
        });
      }}
    >
      <label className="field" htmlFor="settings-org-name">
        <span>Name</span>
        <input
          id="settings-org-name"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          disabled={!props.canEdit}
          required
        />
      </label>
      <label className="field" htmlFor="settings-org-slug">
        <span>Slug</span>
        <input id="settings-org-slug" value={props.slug} disabled readOnly />
      </label>
      {message ? (
        <p role="status" className="muted">
          {message}
        </p>
      ) : null}
      {props.canEdit ? (
        <Button className="sdk-button" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      ) : (
        <p className="muted">You need admin or owner permission to edit this organization.</p>
      )}
    </form>
  );
}
