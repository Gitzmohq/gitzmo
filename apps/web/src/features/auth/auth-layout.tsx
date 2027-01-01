import type { ReactNode } from "react";

export function AuthLayout(props: {
  title: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
  eyebrow?: string;
}) {
  return (
    <main className="auth-shell auth-shell-v2">
      <div className="auth-atmosphere" aria-hidden="true">
        <div className="auth-atmosphere-grid" />
        <div className="auth-atmosphere-glow auth-atmosphere-glow-a" />
        <div className="auth-atmosphere-glow auth-atmosphere-glow-b" />
      </div>

      <section className="auth-card" aria-labelledby="auth-heading">
        <header className="auth-card-header">
          <img className="auth-logo" src="/brand/gitzmo-mark.svg" alt="" width={48} height={48} />
          <p className="brand-mark">Gitzmo</p>
          {props.eyebrow ? <p className="auth-eyebrow">{props.eyebrow}</p> : null}
          <h1 id="auth-heading">{props.title}</h1>
          {props.description ? <p className="muted auth-lead">{props.description}</p> : null}
        </header>

        <div className="auth-card-body">{props.children}</div>

        {props.footer ? <footer className="auth-card-footer">{props.footer}</footer> : null}
      </section>
    </main>
  );
}
