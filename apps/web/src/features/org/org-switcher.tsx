import { useNavigate } from "@tanstack/react-router";
import { authClient } from "#/lib/auth-browser";

type Org = { id: string; name: string; slug: string };

export function OrgSwitcher(props: {
  organizations: Org[];
  activeSlug: string;
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const active = props.organizations.find((item) => item.slug === props.activeSlug);

  return (
    <label
      className={["org-switcher", props.compact ? "is-compact" : ""].filter(Boolean).join(" ")}
    >
      <span className="sr-only">Organization</span>
      <select
        aria-label="Switch organization"
        title={active?.name ?? "Organization"}
        value={props.activeSlug}
        onChange={(event) => {
          const slug = event.currentTarget.value;
          const org = props.organizations.find((item) => item.slug === slug);
          if (!org) return;
          void (async () => {
            await authClient.organization.setActive({ organizationId: org.id });
            await navigate({ to: "/$org", params: { org: org.slug } });
          })();
        }}
      >
        {props.organizations.map((org) => (
          <option key={org.id} value={org.slug}>
            {props.compact ? org.name.slice(0, 1).toUpperCase() : org.name}
          </option>
        ))}
      </select>
    </label>
  );
}
