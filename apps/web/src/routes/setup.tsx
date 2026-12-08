import { createFileRoute, redirect } from "@tanstack/react-router";
import { completeGithubSetup } from "#/lib/github.functions";

export const Route = createFileRoute("/setup")({
  validateSearch: (search: Record<string, unknown>) => ({
    installation_id:
      typeof search.installation_id === "string"
        ? search.installation_id
        : typeof search.installation_id === "number"
          ? String(search.installation_id)
          : undefined,
    setup_action: typeof search.setup_action === "string" ? search.setup_action : undefined,
    state: typeof search.state === "string" ? search.state : undefined,
  }),
  beforeLoad: async ({ search }) => {
    if (!search.installation_id || !search.state) {
      throw redirect({ to: "/" });
    }
    try {
      const result = await completeGithubSetup({
        data: {
          installationId: search.installation_id,
          setupAction: search.setup_action,
          state: search.state,
        },
      });
      if (result.orgSlug) {
        throw redirect({
          to: "/$org/settings/connections",
          params: { org: result.orgSlug },
          search: { linked: true },
        });
      }
      throw redirect({ to: "/onboarding" });
    } catch (error) {
      // Re-throw framework redirects.
      if (error && typeof error === "object" && "to" in error) throw error;
      throw redirect({ to: "/onboarding" });
    }
  },
  component: SetupPage,
});

function SetupPage() {
  return (
    <div className="auth-shell">
      <p className="muted">Finishing GitHub connection…</p>
    </div>
  );
}
