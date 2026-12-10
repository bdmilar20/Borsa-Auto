import type { Dot, VolumeBar } from "./stockChartModel";

const NEUTRAL = "hsl(var(--foreground))";

/** A sale: hollow circle (sold) or hollow diamond (bid to), neutral, never a click target. */
const DotMark = ({
  cx,
  cy,
  variant,
  active,
}: {
  cx: number;
  cy: number;
  variant?: "sold" | "bid";
  active: boolean;
}) => {
  const common = {
    fill: active ? NEUTRAL : "none",
    stroke: NEUTRAL,
    strokeOpacity: active ? 0.9 : variant === "bid" ? 0.4 : 0.55,
    strokeWidth: 1.25,
  };
  if (variant === "bid") {
    const r = active ? 4 : 3;
    return <path d={`M${cx},${cy - r}L${cx + r},${cy}L${cx},${cy + r}L${cx - r},${cy}Z`} {...common} />;
  }
  return <circle cx={cx} cy={cy} r={active ? 3.5 : 2.75} {...common} />;
};

interface ChartUnderlayProps {
  bars: VolumeBar[];
  dots: Dot[];
  /** Time and value to pixel position inside the chart box. */
  px: (t: number) => number;
  py: (v: number) => number;
  /** Hovered month, whose volume bar is drawn darker. */
  hoverT: number | null;
  /** Index into `dots` of the hovered sale. */
  markerHover: number | null;
}

/** Volume bars and sale dots, drawn behind the line. */
const ChartUnderlay = ({ bars, dots, px, py, hoverT, markerHover }: ChartUnderlayProps) => (
  <svg aria-hidden className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible">
    {bars.map((b) => (
      <rect
        key={b.t}
        x={b.x}
        y={b.y}
        width={b.w}
        height={b.h}
        fill={NEUTRAL}
        fillOpacity={hoverT != null && b.t === hoverT ? 0.28 : 0.13}
      />
    ))}
    {dots.map((m, i) => (
      <DotMark key={`${m.t}-${m.v}-${i}`} cx={px(m.ms)} cy={py(m.v)} variant={m.variant} active={markerHover === i} />
    ))}
  </svg>
);

export default ChartUnderlay;
