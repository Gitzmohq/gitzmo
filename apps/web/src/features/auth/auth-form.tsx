import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { type FormEvent, type ReactNode, useState, useTransition } from "react";
import { authClient } from "#/lib/auth-browser";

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
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  );
}

export function SignInForm(props: { callbackURL?: string; disabled?: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        callbackURL: props.callbackURL || "/onboarding",
      });
      if (result.error) {
        setError(result.error.message || "Sign-in failed. Please try again.");
        return;
      }
      window.location.href = props.callbackURL || "/onboarding";
    });
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      <Field
        id="sign-in-email"
        label="Email"
        type="email"
        value={email}
        autoComplete="email"
        placeholder="you@example.com"
        required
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
      <Button className="sdk-button auth-cta" type="submit" disabled={props.disabled || pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function RegisterForm(props: {
  callbackURL?: string;
  disabled?: boolean;
  defaultEmail?: string;
  titleHint?: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState(props.defaultEmail ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    startTransition(async () => {
      const result = await authClient.signUp.email({
        name: name.trim() || email.trim().split("@")[0] || "Owner",
        email: email.trim(),
        password,
        callbackURL: props.callbackURL || "/onboarding",
      });
      if (result.error) {
        setError(result.error.message || "Could not create your account.");
        return;
      }
      window.location.href = props.callbackURL || "/onboarding";
    });
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      {props.titleHint ? <p className="muted tiny">{props.titleHint}</p> : null}
      <Field
        id="register-name"
        label="Name"
        value={name}
        autoComplete="name"
        placeholder="Ada Lovelace"
        required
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
        onChange={setConfirmPassword}
      />
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}
      <Button className="sdk-button auth-cta" type="submit" disabled={props.disabled || pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm(props: { disabled?: boolean }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    startTransition(async () => {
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
    });
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      <Field
        id="forgot-email"
        label="Email"
        type="email"
        value={email}
        autoComplete="email"
        placeholder="you@example.com"
        required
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
      <Button className="sdk-button auth-cta" type="submit" disabled={props.disabled || pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}

export function ResetPasswordForm(props: { token: string; disabled?: boolean }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    startTransition(async () => {
      const result = await authClient.resetPassword({
        newPassword: password,
        token: props.token,
      });
      if (result.error) {
        setError(result.error.message || "Could not reset your password.");
        return;
      }
      window.location.href = "/sign-in?reset=1";
    });
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate>
      <Field
        id="reset-password"
        label="New password"
        type="password"
        value={password}
        autoComplete="new-password"
        placeholder="At least 8 characters"
        required
        minLength={8}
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
        onChange={setConfirmPassword}
      />
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}
      <Button className="sdk-button auth-cta" type="submit" disabled={props.disabled || pending}>
        {pending ? "Saving…" : "Update password"}
      </Button>
    </form>
  );
}
