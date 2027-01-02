import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { BetaNoticeBanner } from "#/components/shell/beta-notice";
import { RegisterForm } from "#/features/auth/auth-form";
import { AuthLayout } from "#/features/auth/auth-layout";
import { getAuthStatus, getSession } from "#/lib/auth.functions";
import { isSafeAppPath } from "#/lib/post-auth-navigation";

export const Route = createFileRoute("/register")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    redirect?: string;
    email?: string;
  } => ({
    ...(typeof search.redirect === "string" && isSafeAppPath(search.redirect)
      ? { redirect: search.redirect }
      : {}),
    ...(typeof search.email === "string" ? { email: search.email } : {}),
  }),
  beforeLoad: async ({ search }) => {
    const session = await getSession();
    if (session) {
      if (isSafeAppPath(search.redirect)) {
        throw redirect({ href: search.redirect });
      }
      throw redirect({ to: "/onboarding" });
    }
  },
  loader: async () => getAuthStatus(),
  component: RegisterPage,
});

function RegisterPage() {
  const status = Route.useLoaderData();
  const search = Route.useSearch();

  return (
    <AuthLayout
      title={status.needsSetup ? "Create owner account" : "Create account"}
      description={
        status.needsSetup
          ? "This is the first account on this Gitzmo instance. It becomes the owner who can create an organization and invite teammates."
          : "Registration is open when you have a pending organization invitation for this email."
      }
      footer={
        <p>
          Already have an account?{" "}
          <Link to="/sign-in" search={search.redirect ? { redirect: search.redirect } : {}}>
            Sign in
          </Link>
        </p>
      }
    >
      {status.betaNotice ? <BetaNoticeBanner /> : null}

      {!status.configured ? (
        <p role="status" className="status-warn">
          Auth is not configured yet. Set <code>DATABASE_URL</code>, <code>BETTER_AUTH_SECRET</code>
          , and <code>BETTER_AUTH_URL</code>.
        </p>
      ) : null}

      <RegisterForm
        callbackURL={search.redirect || "/onboarding"}
        disabled={!status.configured}
        defaultEmail={search.email}
        titleHint={
          status.needsSetup
            ? undefined
            : "Use the same email that received the organization invitation."
        }
      />
    </AuthLayout>
  );
}
