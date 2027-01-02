import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Loader2 } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { getAppBootstrap } from "#/lib/app-bootstrap.functions";
import { authClient } from "#/lib/auth-browser";
import {
  DEFAULT_POST_AUTH_CALLBACK,
  navigatePostAuthDestination,
  preparePostAuthNavigation,
} from "#/lib/post-auth-navigation";

export type AuthFormMode = "sign-in" | "register" | "forgot" | "reset";

function Field(props: {
  id: string;
  label: string;
  type?: string;
  value: string;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  disabled?: boolean;
  side?: ReactNode;
  onChange: (value: string) => void;
}) {
  return (
    <div className="auth-field">
      <div className="auth-field-label-row">
        <label htmlFor={props.id}>{props.label}</label>
        {props.side}
      </div>
      <input
        id={props.id}
        className="auth-input"
        type={props.type ?? "text"}
        value={props.value}
        autoComplete={props.autoComplete}
        placeholder={props.placeholder}
        required={props.required}
        minLength={props.minLength}
        disabled={props.disabled}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  );
}

function AuthSubmitButton(props: {
  pending: boolean;
  disabled?: boolean;
  pendingLabel: string;
  idleLabel: string;
}) {
  return (
    <Button
      className="sdk-button auth-cta"
      type="submit"
      disabled={props.disabled || props.pending}
      aria-busy={props.pending || undefined}
    >
      {props.pending ? (
        <span className="auth-cta-pending">
          <Loader2 className="auth-cta-spinner" aria-hidden="true" size={16} />
          {props.pendingLabel}
        </span>
      ) : (
        props.idleLabel
      )}
    </Button>
  );
}

async function completeAuthAndNavigate(options: {
  callbackURL?: string;
  navigate: ReturnType<typeof useNavigate>;
  invalidateRouter: () => Promise<unknown> | unknown;
}) {
  const prepared = await preparePostAuthNavigation({
    callbackURL: options.callbackURL || DEFAULT_POST_AUTH_CALLBACK,
    fetchBootstrap: () => getAppBootstrap(),
    invalidateRouter: options.invalidateRouter,
  });

  if (typeof console !== "undefined" && console.debug) {
    console.debug("[gitzmo:auth] post-auth timings", prepared.timings, prepared.destination);
  }

  await navigatePostAuthDestination(
    options.navigate as (opts: never) => Promise<unknown> | unknown,
    prepared.destination,
  );
}

export function SignInForm(props: { callbackURL?: string; disabled?: boolean }) {
  const navigate = useNavigate();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        // Navigation is owned by the client so we can seed the route cache and
        // skip the legacy full-page /onboarding bounce.
        callbackURL: props.callbackURL || DEFAULT_POST_AUTH_CALLBACK,
      });
      if (result.error) {
        setError(result.error.message || "Sign-in failed. Please try again.");
        setPending(false);
        return;
      }
      await completeAuthAndNavigate({
        callbackURL: props.callbackURL,
        navigate,
        invalidateRouter: () => router.invalidate(),
      });
      // Stay pending through the route transition; the destination skeleton takes over.
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate aria-busy={pending || undefined}>
      <Field
        id="sign-in-email"
        label="Email"
        type="email"
        value={email}
        autoComplete="email"
        placeholder="you@example.com"
        required
        disabled={pending || props.disabled}
        onChange={setEmail}
      />
      <Field
        id="sign-in-password"
        label="Password"
        type="password"
        value={password}
        autoComplete="current-password"
        placeholder="************"
        required
        minLength={8}
        disabled={pending || props.disabled}
        side={
          <Link to="/forgot-password" className="auth-field-side-link">
            Forgot your password?
          </Link>
        }
        onChange={setPassword}
      />
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}
      <AuthSubmitButton
        pending={pending}
        disabled={props.disabled}
        pendingLabel="Signing in..."
        idleLabel="Sign in"
      />
    </form>
  );
}

export function RegisterForm(props: {
  callbackURL?: string;
  disabled?: boolean;
  defaultEmail?: string;
  titleHint?: string;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(props.defaultEmail ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setPending(true);
    try {
      const result = await authClient.signUp.email({
        name: name.trim() || email.trim().split("@")[0] || "Owner",
        email: email.trim(),
        password,
        callbackURL: props.callbackURL || DEFAULT_POST_AUTH_CALLBACK,
      });
      if (result.error) {
        setError(result.error.message || "Could not create your account.");
        setPending(false);
        return;
      }
      await completeAuthAndNavigate({
        callbackURL: props.callbackURL,
        navigate,
        invalidateRouter: () => router.invalidate(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create your account.");
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate aria-busy={pending || undefined}>
      {props.titleHint ? <p className="muted tiny">{props.titleHint}</p> : null}
      <Field
        id="register-name"
        label="Name"
        value={name}
        autoComplete="name"
        placeholder="Ada Lovelace"
        required
        disabled={pending || props.disabled}
        onChange={setName}
      />
      <Field
        id="register-email"
        label="Email"
        type="email"
        value={email}
        autoComplete="email"
        placeholder="you@example.com"
        required
        disabled={pending || props.disabled}
        onChange={setEmail}
      />
      <Field
        id="register-password"
        label="Password"
        type="password"
        value={password}
        autoComplete="new-password"
        placeholder="At least 8 characters"
        required
        minLength={8}
        disabled={pending || props.disabled}
        onChange={setPassword}
      />
      <Field
        id="register-confirm"
        label="Confirm password"
        type="password"
        value={confirmPassword}
        autoComplete="new-password"
        placeholder="************"
        required
        minLength={8}
        disabled={pending || props.disabled}
        onChange={setConfirmPassword}
      />
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}
      <AuthSubmitButton
        pending={pending}
        disabled={props.disabled}
        pendingLabel="Creating account..."
        idleLabel="Create account"
      />
    </form>
  );
}

export function ForgotPasswordForm(props: { disabled?: boolean }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setMessage(null);
    setPending(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error) {
        setError(result.error.message || "Could not send a reset email.");
        return;
      }
      setMessage(
        "If that email exists in Gitzmo, check your inbox for a reset link. With EMAIL_PROVIDER=console, the link is printed in the web server logs.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send a reset email.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate aria-busy={pending || undefined}>
      <Field
        id="forgot-email"
        label="Email"
        type="email"
        value={email}
        autoComplete="email"
        placeholder="you@example.com"
        required
        disabled={pending || props.disabled}
        onChange={setEmail}
      />
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="status-ok">
          {message}
        </p>
      ) : null}
      <AuthSubmitButton
        pending={pending}
        disabled={props.disabled}
        pendingLabel="Sending..."
        idleLabel="Send reset link"
      />
    </form>
  );
}

export function ResetPasswordForm(props: { token: string; disabled?: boolean }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setPending(true);
    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token: props.token,
      });
      if (result.error) {
        setError(result.error.message || "Could not reset your password.");
        setPending(false);
        return;
      }
      await navigate({ to: "/sign-in", search: { reset: "1" } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset your password.");
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate aria-busy={pending || undefined}>
      <Field
        id="reset-password"
        label="New password"
        type="password"
        value={password}
        autoComplete="new-password"
        placeholder="At least 8 characters"
        required
        minLength={8}
        disabled={pending || props.disabled}
        onChange={setPassword}
      />
      <Field
        id="reset-confirm"
        label="Confirm password"
        type="password"
        value={confirmPassword}
        autoComplete="new-password"
        placeholder="************"
        required
        minLength={8}
        disabled={pending || props.disabled}
        onChange={setConfirmPassword}
      />
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}
      <AuthSubmitButton
        pending={pending}
        disabled={props.disabled}
        pendingLabel="Saving..."
        idleLabel="Update password"
      />
    </form>
  );
}
