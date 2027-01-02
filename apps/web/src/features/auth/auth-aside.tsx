import { Link } from "@tanstack/react-router";
import { GitPullRequest, type LucideIcon, Map as MapIcon, Network } from "lucide-react";
import { AuthArt } from "#/components/illustrations";

const FEATURES: { title: string; body: string; Icon: LucideIcon }[] = [
  {
    title: "Repo maps",
    body: "See dependency and architecture views so PRs land in the right neighborhood.",
    Icon: MapIcon,
  },
  {
    title: "PR blast radius",
    body: "Trace which modules and services a change can touch before you merge.",
    Icon: GitPullRequest,
  },
  {
    title: "Team overview",
    body: "Track reviews, delivery, and workspace health across the repos you install.",
    Icon: Network,
  },
];

export function AuthAside(props: { className?: string }) {
  return (
    <aside className={["auth-aside", props.className].filter(Boolean).join(" ")}>
      <div className="auth-aside-art">
        <AuthArt />
      </div>

      <p className="auth-aside-label">Once you are signed in</p>

      <ul className="auth-aside-features">
        {FEATURES.map((feature) => (
          <li key={feature.title} className="auth-aside-feature">
            <span className="auth-aside-feature-icon" aria-hidden="true">
              <feature.Icon size={18} />
            </span>
            <div className="auth-aside-feature-copy">
              <p className="auth-aside-feature-title">{feature.title}</p>
              <p className="muted tiny">{feature.body}</p>
            </div>
          </li>
        ))}
      </ul>

      <p className="muted tiny auth-aside-foot">
        Self-host Gitzmo for your own org. <Link to="/">Back home</Link>.
      </p>
    </aside>
  );
}
