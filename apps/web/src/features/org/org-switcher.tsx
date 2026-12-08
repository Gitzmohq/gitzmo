import { useNavigate } from "@tanstack/react-router";
import { authClient } from "#/lib/auth-browser";

type Org = { id: string; name: string; slug: string };

export function OrgSwitcher(props: { organizations: Org[]; activeSlug: string }) {
  const navigate = useNavigate();

  return (
    <label className="org-switcher">
      <span className="sr-only">Organization</span>
      <select
        aria-label="Switch organization"
        value={props.activeSlug}
        onChange={(event) => {
          const slug = event.currentTarget.value;
          const org = props.organizations.find((item) => item.slug === slug);
          if (!org) return;
          void (async () => {
            await authClient.organization.setActive({ organizationId: org.id });
            await navigate({ to: "/$org/settings/general", params: { org: org.slug } });
          })();
        }}
      >
        {props.organizations.map((org) => (
          <option key={org.id} value={org.slug}>
            {org.name}
          </option>
        ))}
      </select>
    </label>
  );
}
