import type { ReactNode } from "react";
import { AuthAside } from "#/features/auth/auth-aside";

export function AuthLayout(props: {
  title: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
  eyebrow?: string;
}) {
  return (
    <main className="auth-shell auth-shell-v2 auth-shell-split">
      <div className="auth-atmosphere" aria-hidden="true">
        <div className="auth-atmosphere-grid" />
        <div className="auth-atmosphere-glow auth-atmosphere-glow-a" />
        <div className="auth-atmosphere-glow auth-atmosphere-glow-b" />
      </div>

      <div className="auth-split">
        <section className="auth-form-column" aria-labelledby="auth-heading">
          <header className="auth-form-header">
            <img className="auth-logo" src="/brand/gitzmo-mark.svg" alt="" width={40} height={40} />
            <p className="brand-mark">Gitzmo</p>
            {props.eyebrow ? <p className="auth-eyebrow">{props.eyebrow}</p> : null}
            <h1 id="auth-heading">{props.title}</h1>
            {props.description ? <p className="muted auth-lead">{props.description}</p> : null}
          </header>

          <div className="auth-form-body">{props.children}</div>

          {props.footer ? <footer className="auth-form-footer">{props.footer}</footer> : null}
        </section>

        <AuthAside className="auth-visual-column" />
      </div>
    </main>
  );
}
