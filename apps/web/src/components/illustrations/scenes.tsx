import type { ReactNode } from "react";
import { GitzmoMascot } from "./mascot";

export const ILLUSTRATION_NAMES = [
  "repos",
  "pulls",
  "inbox",
  "notifications",
  "bugs",
  "reviews",
  "analytics",
  "chart",
  "search",
  "members",
  "attention",
  "error",
  "notFound",
  "forbidden",
  "offline",
  "success",
  "indexing",
  "discussion",
  "generic",
] as const;

export type IllustrationName = (typeof ILLUSTRATION_NAMES)[number];

function Frame(props: { children: ReactNode; className?: string }) {
  return (
    <g
      className={props.className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {props.children}
    </g>
  );
}

/** Empty repository shelves with the mascot peeking in. */
function ReposScene() {
  return (
    <Frame>
      <rect
        x="18"
        y="28"
        width="124"
        height="78"
        rx="10"
        className="gz-illust-stroke"
        opacity="0.35"
      />
      <path d="M34 52 H126 M34 76 H126" className="gz-illust-stroke" opacity="0.28" />
      <rect
        x="40"
        y="36"
        width="28"
        height="12"
        rx="3"
        className="gz-illust-stroke"
        opacity="0.45"
      />
      <rect
        x="74"
        y="36"
        width="28"
        height="12"
        rx="3"
        className="gz-illust-stroke"
        opacity="0.28"
      />
      <rect
        x="40"
        y="60"
        width="28"
        height="12"
        rx="3"
        className="gz-illust-stroke"
        opacity="0.28"
      />
      <rect
        x="74"
        y="60"
        width="40"
        height="12"
        rx="3"
        className="gz-illust-stroke"
        opacity="0.2"
      />
      <GitzmoMascot x={128} y={88} scale={0.72} inspecting />
      <circle cx={108} cy={42} r={10} className="gz-illust-accent" opacity="0.55" />
      <path d="M115 49 L124 58" className="gz-illust-accent" strokeWidth={2} />
    </Frame>
  );
}

/** Empty pull-request stack. */
function PullsScene() {
  return (
    <Frame>
      <rect
        x="36"
        y="30"
        width="72"
        height="88"
        rx="8"
        className="gz-illust-stroke"
        opacity="0.3"
      />
      <path d="M48 48 H96 M48 64 H88 M48 80 H92" className="gz-illust-stroke" opacity="0.28" />
      <circle cx={52} cy={100} r={5} className="gz-illust-accent" />
      <path d="M52 105 V118" className="gz-illust-accent" />
      <path d="M52 112 H66" className="gz-illust-accent" />
      <circle cx={70} cy={112} r={5} className="gz-illust-accent" />
      <GitzmoMascot x={128} y={54} scale={0.78} inspecting />
    </Frame>
  );
}

/** Empty inbox tray. */
function InboxScene() {
  return (
    <Frame>
      <path d="M28 54 L48 36 H112 L132 54 V98 H28 Z" className="gz-illust-stroke" opacity="0.4" />
      <path d="M28 54 H132" className="gz-illust-stroke" opacity="0.35" />
      <path d="M56 72 H104" className="gz-illust-stroke" opacity="0.22" />
      <GitzmoMascot x={80} y={78} scale={0.7} />
      <circle
        cx={118}
        cy={40}
        r={9}
        className="gz-illust-accent-fill"
        opacity="0.16"
        stroke="none"
      />
      <path d="M118 35 V42 M114.5 38.5 H121.5" className="gz-illust-accent" strokeWidth={1.8} />
    </Frame>
  );
}

/** Empty notifications bell. */
function NotificationsScene() {
  return (
    <Frame>
      <path
        d="M80 34 C66 34 58 46 58 58 V72 L48 86 H112 L102 72 V58 C102 46 94 34 80 34 Z"
        className="gz-illust-stroke"
        opacity="0.4"
      />
      <path d="M72 90 C74 98 86 98 88 90" className="gz-illust-stroke" opacity="0.4" />
      <GitzmoMascot x={80} y={58} scale={0.55} />
      <circle cx={104} cy={40} r={8} className="gz-illust-accent" opacity="0.7" />
      <path d="M104 36.5 V43.5" className="gz-illust-accent" />
    </Frame>
  );
}

/** Bugs / findings empty: magnifier, no pests. */
function BugsScene() {
  return (
    <Frame>
      <circle cx={68} cy={58} r={28} className="gz-illust-stroke" opacity="0.35" />
      <path d="M88 78 L112 102" className="gz-illust-accent" strokeWidth={2.4} />
      <path d="M56 52 H80 M68 40 V64" className="gz-illust-stroke" opacity="0.25" />
      <GitzmoMascot x={128} y={46} scale={0.7} inspecting />
    </Frame>
  );
}

/** AI reviews clipboard empty. */
function ReviewsScene() {
  return (
    <Frame>
      <rect
        x="42"
        y="28"
        width="70"
        height="92"
        rx="8"
        className="gz-illust-stroke"
        opacity="0.35"
      />
      <rect
        x="60"
        y="22"
        width="34"
        height="14"
        rx="5"
        className="gz-illust-accent"
        opacity="0.7"
      />
      <path d="M56 52 H98 M56 68 H90 M56 84 H94" className="gz-illust-stroke" opacity="0.25" />
      <GitzmoMascot x={128} y={78} scale={0.72} inspecting />
    </Frame>
  );
}

/** Empty analytics / chart axes. */
function ChartScene() {
  return (
    <Frame>
      <path d="M34 104 V36 H126" className="gz-illust-stroke" opacity="0.35" />
      <path
        d="M46 92 H58 M68 92 H80 M90 92 H102 M112 92 H124"
        className="gz-illust-stroke"
        opacity="0.2"
      />
      <path
        d="M46 88 C58 88 62 70 74 70 C86 70 90 54 102 54 C110 54 116 62 122 48"
        className="gz-illust-accent"
        opacity="0.55"
        strokeDasharray="3 4"
      />
      <GitzmoMascot x={118} y={88} scale={0.62} inspecting />
    </Frame>
  );
}

/** Search / filter with no hits. */
function SearchScene() {
  return (
    <Frame>
      <circle cx={72} cy={58} r={26} className="gz-illust-stroke" opacity="0.4" />
      <path d="M91 77 L114 100" className="gz-illust-accent" strokeWidth={2.4} />
      <path d="M60 58 H84" className="gz-illust-stroke" opacity="0.3" />
      <GitzmoMascot x={128} y={44} scale={0.7} />
      <path d="M62 48 L68 54 M68 48 L62 54" className="gz-illust-stroke" opacity="0.45" />
    </Frame>
  );
}

/** Members / invites: empty seats. */
function MembersScene() {
  return (
    <Frame>
      <circle cx={52} cy={48} r={12} className="gz-illust-stroke" opacity="0.3" />
      <path d="M34 78 C34 64 70 64 70 78" className="gz-illust-stroke" opacity="0.3" />
      <circle cx={108} cy={48} r={12} className="gz-illust-stroke" opacity="0.22" />
      <path d="M90 78 C90 64 126 64 126 78" className="gz-illust-stroke" opacity="0.22" />
      <GitzmoMascot x={80} y={92} scale={0.68} />
      <path d="M72 40 H88" className="gz-illust-accent" opacity="0.7" />
      <path d="M80 32 V48" className="gz-illust-accent" opacity="0.7" />
    </Frame>
  );
}

/** Needs attention cleared. */
function AttentionScene() {
  return (
    <Frame>
      <circle cx={80} cy={64} r={36} className="gz-illust-stroke" opacity="0.28" />
      <GitzmoMascot x={80} y={60} scale={0.85} />
      <path d="M64 92 L74 100 L98 78" className="gz-illust-accent" strokeWidth={2.2} />
    </Frame>
  );
}

/** Error / crash. */
function ErrorScene() {
  return (
    <Frame>
      <rect
        x="40"
        y="34"
        width="80"
        height="64"
        rx="10"
        className="gz-illust-stroke"
        opacity="0.35"
      />
      <path d="M56 54 H104 M56 68 H92" className="gz-illust-stroke" opacity="0.25" />
      <path d="M52 28 L40 16 M108 28 L120 16" className="gz-illust-accent" opacity="0.8" />
      <path d="M46 22 H40 M114 22 H120" className="gz-illust-accent" opacity="0.8" />
      <GitzmoMascot x={80} y={66} scale={0.72} />
      <path
        d="M68 62 C70 58 74 58 76 62 M84 62 C86 58 90 58 92 62"
        className="gz-illust-stroke"
        opacity="0.7"
      />
    </Frame>
  );
}

/** 404 / not found. */
function NotFoundScene() {
  return (
    <Frame>
      <path d="M40 100 H120" className="gz-illust-stroke" opacity="0.3" />
      <path d="M56 100 V62 L80 44 L104 62 V100" className="gz-illust-stroke" opacity="0.35" />
      <circle cx={80} cy={72} r={10} className="gz-illust-accent" opacity="0.65" />
      <path d="M80 67 V74 M80 78 V79" className="gz-illust-accent" />
      <GitzmoMascot x={128} y={48} scale={0.7} inspecting />
      <text
        x="28"
        y="40"
        className="gz-illust-fill"
        fontFamily="IBM Plex Mono, ui-monospace, monospace"
        fontSize="16"
        fontWeight="700"
        opacity="0.45"
      >
        404
      </text>
    </Frame>
  );
}

/** Forbidden / unauthorized. */
function ForbiddenScene() {
  return (
    <Frame>
      <rect
        x="48"
        y="48"
        width="64"
        height="52"
        rx="8"
        className="gz-illust-stroke"
        opacity="0.35"
      />
      <path d="M60 48 V40 C60 28 100 28 100 40 V48" className="gz-illust-stroke" opacity="0.4" />
      <circle cx={80} cy={70} r={6} className="gz-illust-accent" />
      <path d="M80 76 V88" className="gz-illust-accent" />
      <GitzmoMascot x={128} y={44} scale={0.7} />
    </Frame>
  );
}

/** Offline / reconnecting. */
function OfflineScene() {
  return (
    <Frame>
      <path d="M48 70 H72" className="gz-illust-stroke" opacity="0.4" />
      <path d="M88 70 H112" className="gz-illust-stroke" opacity="0.4" />
      <rect
        x="36"
        y="58"
        width="16"
        height="24"
        rx="3"
        className="gz-illust-stroke"
        opacity="0.4"
      />
      <rect
        x="108"
        y="58"
        width="16"
        height="24"
        rx="3"
        className="gz-illust-stroke"
        opacity="0.4"
      />
      <path d="M76 62 L84 78 M84 62 L76 78" className="gz-illust-accent" strokeWidth={2} />
      <GitzmoMascot x={80} y={36} scale={0.65} />
      <path
        d="M64 100 C70 92 90 92 96 100"
        className="gz-illust-stroke"
        opacity="0.3"
        strokeDasharray="3 3"
      />
    </Frame>
  );
}

/** Success confirmation. */
function SuccessScene() {
  return (
    <Frame>
      <circle cx={80} cy={64} r={38} className="gz-illust-accent" opacity="0.45" />
      <path d="M58 66 L72 80 L104 48" className="gz-illust-accent" strokeWidth={2.4} />
      <GitzmoMascot x={80} y={64} scale={0.55} />
    </Frame>
  );
}

/** Indexing / loading in progress. */
function IndexingScene() {
  return (
    <Frame>
      <circle
        cx={80}
        cy={64}
        r={34}
        className="gz-illust-stroke gz-illust-spin-track"
        opacity="0.2"
      />
      <path
        d="M80 30 A34 34 0 0 1 114 64"
        className="gz-illust-accent gz-illust-spin"
        strokeWidth={2.4}
      />
      <GitzmoMascot x={80} y={64} scale={0.72} inspecting />
      <path d="M52 104 H108" className="gz-illust-stroke" opacity="0.22" />
      <path d="M60 110 H100" className="gz-illust-stroke" opacity="0.16" />
    </Frame>
  );
}

/** Empty discussion thread. */
function DiscussionScene() {
  return (
    <Frame>
      <rect
        x="32"
        y="36"
        width="70"
        height="42"
        rx="10"
        className="gz-illust-stroke"
        opacity="0.35"
      />
      <path d="M48 78 L56 68 H90" className="gz-illust-stroke" opacity="0.35" />
      <path d="M46 50 H84 M46 60 H74" className="gz-illust-stroke" opacity="0.25" />
      <GitzmoMascot x={122} y={78} scale={0.7} />
    </Frame>
  );
}

/** Generic empty / calm. */
function GenericScene() {
  return (
    <Frame>
      <circle cx={80} cy={70} r={40} className="gz-illust-stroke" opacity="0.22" />
      <GitzmoMascot x={80} y={68} scale={0.9} />
    </Frame>
  );
}

const SCENES: Record<IllustrationName, () => ReactNode> = {
  repos: ReposScene,
  pulls: PullsScene,
  inbox: InboxScene,
  notifications: NotificationsScene,
  bugs: BugsScene,
  reviews: ReviewsScene,
  analytics: ChartScene,
  chart: ChartScene,
  search: SearchScene,
  members: MembersScene,
  attention: AttentionScene,
  error: ErrorScene,
  notFound: NotFoundScene,
  forbidden: ForbiddenScene,
  offline: OfflineScene,
  success: SuccessScene,
  indexing: IndexingScene,
  discussion: DiscussionScene,
  generic: GenericScene,
};

export function IllustrationScene(props: { name: IllustrationName }) {
  const Scene = SCENES[props.name] ?? GenericScene;
  return <Scene />;
}
