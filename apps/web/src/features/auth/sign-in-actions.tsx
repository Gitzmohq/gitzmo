import { Link } from "@tanstack/react-router";

/** Primary CTA that routes into the email/password auth screens. */
export function SignInActions(props: {
  configured: boolean;
  needsSetup?: boolean;
  label?: string;
  href?: string;
}) {
  const href = props.href ?? (props.needsSetup ? "/register" : "/sign-in");
  const label = props.label ?? (props.needsSetup ? "Create owner account" : "Sign in with email");

  if (!props.configured) {
    return (
      <button type="button" className="sdk-button auth-cta sdk-button-pill" disabled>
        {label}
      </button>
    );
  }

  return (
    <Link to={href} className="sdk-button auth-cta sdk-button-pill">
      {label}
    </Link>
  );
}
