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

type GraphNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  delay: string;
};

const NODES: GraphNode[] = [
  { id: "web", label: "web", x: 58, y: 44, delay: "0ms" },
  { id: "api", label: "api", x: 160, y: 36, delay: "180ms" },
  { id: "auth", label: "auth", x: 258, y: 58, delay: "360ms" },
  { id: "jobs", label: "jobs", x: 88, y: 108, delay: "540ms" },
  { id: "db", label: "db", x: 220, y: 118, delay: "720ms" },
];

const EDGES: { from: string; to: string; delay: string }[] = [
  { from: "web", to: "api", delay: "0ms" },
  { from: "api", to: "auth", delay: "120ms" },
  { from: "web", to: "jobs", delay: "240ms" },
  { from: "api", to: "db", delay: "360ms" },
  { from: "jobs", to: "db", delay: "480ms" },
  { from: "auth", to: "db", delay: "600ms" },
];

const NODE_MAP = new Map(NODES.map((node) => [node.id, node]));

/** Original Gitzmo dependency-map sketch. Not derived from Skrub's browser collage. */
function DependencyGraphArt() {
  return (
    <svg
      viewBox="0 0 320 190"
      fill="none"
      strokeWidth="1.4"
      className="auth-art"
      aria-hidden="true"
    >
      <rect
        x="12"
        y="12"
        width="296"
        height="166"
        rx="16"
        className="auth-art-stroke"
        opacity="0.18"
      />

      {EDGES.map((edge) => {
        const from = NODE_MAP.get(edge.from);
        const to = NODE_MAP.get(edge.to);
        if (!from || !to) return null;
        return (
          <path
            key={`${edge.from}-${edge.to}`}
            d={`M${from.x} ${from.y} L${to.x} ${to.y}`}
            className="auth-art-stroke auth-art-edge"
            opacity="0.28"
            style={{ animationDelay: edge.delay }}
          />
        );
      })}

      {NODES.map((node) => (
        <g key={node.id} className="auth-art-node" style={{ animationDelay: node.delay }}>
          <circle
            cx={node.x}
            cy={node.y}
            r="18"
            className="auth-art-node-halo auth-art-accent-fill"
          />
          <circle
            cx={node.x}
            cy={node.y}
            r="11"
            className="auth-art-stroke auth-art-node-core"
            fill="var(--ui-bg)"
          />
          <text
            x={node.x}
            y={node.y + 28}
            textAnchor="middle"
            className="auth-art-fill"
            fontFamily="IBM Plex Mono, ui-monospace, monospace"
            fontSize="9"
            fontWeight="600"
            opacity="0.72"
          >
            {node.label}
          </text>
        </g>
      ))}

      <g className="auth-art-pulse" style={{ animationDelay: "900ms" }}>
        <circle cx="220" cy="118" r="22" className="auth-art-accent" opacity="0.55" />
        <circle cx="220" cy="118" r="30" className="auth-art-accent" opacity="0.28" />
      </g>

      {/* Fixed bottom-left chip, clear of every node and label in both themes. */}
      <g className="auth-art-callout">
        <rect
          x="22"
          y="158"
          width="88"
          height="20"
          rx="10"
          className="auth-art-accent-fill"
          opacity="0.14"
        />
        <text
          x="66"
          y="171"
          textAnchor="middle"
          className="auth-art-fill"
          fontFamily="IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
          fontSize="9"
          fontWeight="600"
          opacity="0.8"
        >
          blast radius
        </text>
      </g>
    </svg>
  );
}

export function AuthAside(props: { className?: string }) {
  return (
    <aside className={["auth-aside", props.className].filter(Boolean).join(" ")}>
      <div className="auth-aside-art">
        <DependencyGraphArt />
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
