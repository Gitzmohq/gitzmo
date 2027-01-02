import { GitzmoMascot } from "./mascot";

/**
 * Original animated auth hero: Gitzmo inspecting a codebase map while reviewing a PR.
 * Line-art, currentColor + accent tokens. Not derived from Skrub or the old node graph.
 */
export function AuthArt() {
  return (
    <svg
      viewBox="0 0 320 190"
      fill="none"
      className="auth-art"
      aria-hidden="true"
      focusable="false"
      role="presentation"
    >
      {/* Soft stage */}
      <rect
        x="12"
        y="12"
        width="296"
        height="166"
        rx="16"
        className="auth-art-stroke"
        opacity="0.16"
        strokeWidth="1.4"
      />

      {/* Codebase map panel */}
      <g className="auth-art-panel" style={{ animationDelay: "0ms" }}>
        <rect
          x="28"
          y="28"
          width="150"
          height="118"
          rx="12"
          className="auth-art-stroke"
          opacity="0.32"
          strokeWidth="1.4"
        />
        <text
          x="40"
          y="48"
          className="auth-art-fill"
          fontFamily="IBM Plex Mono, ui-monospace, monospace"
          fontSize="9"
          fontWeight="600"
          opacity="0.55"
        >
          codebase map
        </text>

        {/* Package nodes */}
        <g className="auth-art-map-node" style={{ animationDelay: "120ms" }}>
          <rect
            x="42"
            y="60"
            width="44"
            height="22"
            rx="6"
            className="auth-art-stroke"
            opacity="0.45"
          />
          <text
            x="64"
            y="74"
            textAnchor="middle"
            className="auth-art-fill"
            fontFamily="IBM Plex Mono, ui-monospace, monospace"
            fontSize="8"
            opacity="0.7"
          >
            web
          </text>
        </g>
        <g className="auth-art-map-node" style={{ animationDelay: "280ms" }}>
          <rect
            x="108"
            y="58"
            width="44"
            height="22"
            rx="6"
            className="auth-art-stroke"
            opacity="0.45"
          />
          <text
            x="130"
            y="72"
            textAnchor="middle"
            className="auth-art-fill"
            fontFamily="IBM Plex Mono, ui-monospace, monospace"
            fontSize="8"
            opacity="0.7"
          >
            api
          </text>
        </g>
        <g className="auth-art-map-node" style={{ animationDelay: "440ms" }}>
          <rect
            x="74"
            y="100"
            width="52"
            height="22"
            rx="6"
            className="auth-art-stroke"
            opacity="0.45"
          />
          <text
            x="100"
            y="114"
            textAnchor="middle"
            className="auth-art-fill"
            fontFamily="IBM Plex Mono, ui-monospace, monospace"
            fontSize="8"
            opacity="0.7"
          >
            core
          </text>
        </g>

        {/* Map edges */}
        <path
          d="M86 82 L100 100"
          className="auth-art-stroke auth-art-edge"
          opacity="0.28"
          strokeWidth="1.3"
          style={{ animationDelay: "200ms" }}
        />
        <path
          d="M130 80 L112 100"
          className="auth-art-stroke auth-art-edge"
          opacity="0.28"
          strokeWidth="1.3"
          style={{ animationDelay: "360ms" }}
        />
      </g>

      {/* PR review card */}
      <g className="auth-art-panel" style={{ animationDelay: "180ms" }}>
        <rect
          x="192"
          y="36"
          width="100"
          height="92"
          rx="12"
          className="auth-art-stroke"
          opacity="0.32"
          strokeWidth="1.4"
        />
        <text
          x="204"
          y="56"
          className="auth-art-fill"
          fontFamily="IBM Plex Mono, ui-monospace, monospace"
          fontSize="9"
          fontWeight="600"
          opacity="0.55"
        >
          PR #142
        </text>
        <path
          d="M204 68 H272 M204 80 H260 M204 92 H266"
          className="auth-art-stroke auth-art-scanline"
          opacity="0.28"
          strokeWidth="1.3"
          style={{ animationDelay: "500ms" }}
        />
        <g className="auth-art-pulse" style={{ animationDelay: "700ms" }}>
          <rect
            x="204"
            y="104"
            width="52"
            height="12"
            rx="6"
            className="auth-art-accent-fill"
            opacity="0.18"
          />
          <text
            x="230"
            y="113"
            textAnchor="middle"
            className="auth-art-fill"
            fontFamily="IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
            fontSize="8"
            fontWeight="600"
            opacity="0.75"
          >
            reviewing
          </text>
        </g>
      </g>

      {/* Mascot with accent gaze ring */}
      <g className="auth-art-mascot" style={{ animationDelay: "240ms" }}>
        <circle cx="160" cy="148" r="26" className="auth-art-accent-fill" opacity="0.08" />
        <GitzmoMascot x={160} y={146} scale={1.05} inspecting />
      </g>

      {/* Magnifier accent over the map */}
      <g className="auth-art-lens" style={{ animationDelay: "600ms" }}>
        <circle
          cx="100"
          cy="88"
          r="14"
          className="auth-art-accent"
          opacity="0.65"
          strokeWidth="1.6"
        />
        <path d="M110 98 L120 108" className="auth-art-accent" strokeWidth="2" />
      </g>
    </svg>
  );
}
