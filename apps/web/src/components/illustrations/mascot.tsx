/** Shared Gitzmo cat-head mark for line-art illustrations (ears + antenna). */

type MascotProps = {
  x?: number;
  y?: number;
  scale?: number;
  className?: string;
  /** When true, eyes look slightly down-left (inspecting). */
  inspecting?: boolean;
};

/** Compact cat head centered at (x, y). Default fits a ~48 unit square. */
export function GitzmoMascot({
  x = 0,
  y = 0,
  scale = 1,
  className,
  inspecting = false,
}: MascotProps) {
  const eyeOffset = inspecting ? -1.5 : 0;
  return (
    <g
      className={className}
      transform={`translate(${x} ${y}) scale(${scale})`}
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      {/* Antenna */}
      <path d="M0 -26 V -34" className="gz-illust-stroke" />
      <circle cx={0} cy={-36} r={2.4} className="gz-illust-accent-fill" stroke="none" />

      {/* Ears */}
      <path d="M-16 -10 L-22 -24 L-6 -16" className="gz-illust-stroke" />
      <path d="M16 -10 L22 -24 L6 -16" className="gz-illust-stroke" />

      {/* Head */}
      <circle cx={0} cy={0} r={18} className="gz-illust-stroke" />

      {/* Eyes */}
      <ellipse
        cx={-6.5 + eyeOffset}
        cy={-1}
        rx={3.2}
        ry={4.2}
        className="gz-illust-fill"
        stroke="none"
      />
      <ellipse
        cx={6.5 + eyeOffset}
        cy={-1}
        rx={3.2}
        ry={4.2}
        className="gz-illust-fill"
        stroke="none"
      />
    </g>
  );
}
