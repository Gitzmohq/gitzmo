import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getAuth, isAuthConfigured } from "./auth.server";

export const listOrganizations = createServerFn({ method: "GET" }).handler(async () => {
  if (!isAuthConfigured()) return [];
  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  if (!session) return [];
  const orgs = await getAuth().api.listOrganizations({ headers });
  return orgs ?? [];
});

export const getActiveOrganization = createServerFn({ method: "GET" }).handler(async () => {
  if (!isAuthConfigured()) return null;
  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  if (!session) return null;
  const full = await getAuth().api.getFullOrganization({ headers });
  return full ?? null;
});

export const getOrganizationBySlug = createServerFn({ method: "GET" })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    if (!isAuthConfigured()) return null;
    const headers = getRequestHeaders();
    const session = await getAuth().api.getSession({ headers });
    if (!session) return null;

    const activeOrganizationId =
      "session" in session
        ? (session.session as { activeOrganizationId?: string | null }).activeOrganizationId
        : undefined;

    // Fast path: active org already matches — skip list + setActive write.
    if (activeOrganizationId) {
      const active = await getAuth().api.getFullOrganization({ headers });
      if (active?.slug === slug) return active;
    }

    const orgs = await getAuth().api.listOrganizations({ headers });
    const match = (orgs ?? []).find((org) => org.slug === slug);
    if (!match) return null;

    if (activeOrganizationId !== match.id) {
      await getAuth().api.setActiveOrganization({
        headers,
        body: { organizationId: match.id },
      });
    }

    return getAuth().api.getFullOrganization({ headers });
  });
