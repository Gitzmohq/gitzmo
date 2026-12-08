import { useNavigate } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { useState, useTransition } from "react";
import { authClient } from "#/lib/auth-browser";

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export function OnboardingForm(props: { defaultName: string }) {
  const navigate = useNavigate();
  const [name, setName] = useState(props.defaultName);
  const [slug, setSlug] = useState(() => slugify(props.defaultName));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await authClient.organization.create({ name, slug });
          if (result.error) {
            setError(result.error.message || "Could not create organization");
            return;
          }
          await authClient.organization.setActive({ organizationId: result.data.id });
          await navigate({
            to: "/$org/settings/general",
            params: { org: result.data.slug },
          });
        });
      }}
    >
      <label className="field" htmlFor="org-name">
        <span>Name</span>
        <input
          id="org-name"
          value={name}
          onChange={(event) => {
            const next = event.currentTarget.value;
            setName(next);
            setSlug(slugify(next));
          }}
          required
          // biome-ignore lint/a11y/noAutofocus: onboarding is a single-purpose form
          autoFocus
        />
      </label>
      <label className="field" htmlFor="org-slug">
        <span>Slug</span>
        <input
          id="org-slug"
          value={slug}
          onChange={(event) => setSlug(slugify(event.currentTarget.value))}
          required
          pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
        />
      </label>
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}
      <Button className="sdk-button auth-cta" type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create organization"}
      </Button>
    </form>
  );
}
