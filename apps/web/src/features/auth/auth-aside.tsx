import { Link } from "@tanstack/react-router";
import { GitPullRequest, type LucideIcon, Map as MapIcon, Network } from "lucide-react";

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

/** Line drawing of a repo dashboard with a PR card. Original art, not a third-party copy. */
function RepoCollage() {
  return (
    <svg
      viewBox="0 0 320 190"
      fill="none"
      strokeWidth="1.4"
      className="auth-art"
      aria-hidden="true"
    >
      <rect
        x="36"
        y="18"
        width="200"
        height="138"
        rx="10"
        className="auth-art-stroke"
        opacity="0.45"
      />
      <path d="M36 40h200" className="auth-art-stroke" opacity="0.28" />
      {[48, 60, 72].map((x) => (
        <circle key={x} cx={x} cy={29} r="2.2" className="auth-art-stroke" opacity="0.4" />
      ))}
      <rect x="86" y="25" width="118" height="8" rx="4" className="auth-art-stroke" opacity="0.2" />

      {/* Scan sits under labels/swatches so it never strikes through text. */}
      <rect
        x="36"
        y="88"
        width="200"
        height="2"
        rx="1"
        className="auth-art-accent-fill auth-art-scan"
      />

      <text
        x="52"
        y="62"
        className="auth-art-fill auth-art-rise"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize="15"
        fontWeight="600"
        opacity="0.85"
      >
        main
      </text>
      <text
        x="96"
        y="61"
        className="auth-art-fill"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize="8"
        opacity="0.4"
      >
        branch
      </text>
      <text
        x="52"
        y="80"
        className="auth-art-fill auth-art-rise"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize="11"
        fontWeight="500"
        opacity="0.7"
        style={{ animationDelay: "150ms" }}
      >
        12 open PRs
      </text>

      <g className="auth-art-swatch">
        <rect
          x="52"
          y="96"
          width="18"
          height="18"
          rx="4"
          className="auth-art-accent-fill auth-art-accent"
        />
      </g>
      <g className="auth-art-swatch" style={{ animationDelay: "120ms" }}>
        <rect
          x="76"
          y="96"
          width="18"
          height="18"
          rx="4"
          className="auth-art-stroke"
          fillOpacity="0.08"
        />
      </g>
      <g className="auth-art-swatch" style={{ animationDelay: "240ms" }}>
        <rect
          x="100"
          y="96"
          width="18"
          height="18"
          rx="4"
          className="auth-art-stroke"
          fillOpacity="0.08"
        />
      </g>

      <rect
        x="52"
        y="124"
        width="54"
        height="14"
        rx="7"
        className="auth-art-accent auth-art-rise"
        style={{ animationDelay: "300ms" }}
      />
      <rect
        x="112"
        y="126"
        width="36"
        height="10"
        rx="2"
        className="auth-art-stroke"
        opacity="0.3"
      />

      <rect
        x="214"
        y="58"
        width="78"
        height="86"
        rx="8"
        className="auth-art-stroke auth-art-rise"
        opacity="0.45"
        style={{ animationDelay: "200ms" }}
      />
      <rect x="226" y="72" width="54" height="10" rx="5" className="auth-art-accent" />
      <rect
        x="226"
        y="90"
        width="54"
        height="8"
        rx="2"
        className="auth-art-stroke"
        opacity="0.28"
      />
      <rect
        x="226"
        y="104"
        width="36"
        height="8"
        rx="2"
        className="auth-art-stroke"
        opacity="0.2"
      />
      <rect
        x="226"
        y="118"
        width="54"
        height="14"
        rx="4"
        className="auth-art-stroke"
        opacity="0.35"
      />
    </svg>
  );
}

export function AuthAside(props: { className?: string }) {
  return (
    <aside className={["auth-aside", props.className].filter(Boolean).join(" ")}>
      <div className="auth-aside-art">
        <RepoCollage />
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
