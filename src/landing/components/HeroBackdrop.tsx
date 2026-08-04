/* ---------------------------------------------------------------------------
 * HERO ANIMATION SLOT
 *
 * This is the one piece of the landing page designed to be thrown away. It is
 * a self-contained decorative layer: it takes no props, renders behind the hero
 * copy, and nothing else imports from it. To swap in an animation built
 * elsewhere (21st.dev, a Lottie file, a canvas sketch, a video), replace the
 * body of this component and leave the export alone — Hero.tsx will keep
 * working untouched.
 *
 * Constraints worth preserving in any replacement:
 *   - absolutely positioned, `pointer-events-none`, `aria-hidden`
 *   - monotone: greys and white only. Green and red are reserved site-wide for
 *     appreciation and depreciation, and mean nothing decoratively
 *   - bottom edge fades into hsl(var(--background)) so the section below joins
 *     seamlessly
 *   - honours `prefers-reduced-motion` (landing.css disables the keyframes)
 * ------------------------------------------------------------------------- */

// A plausible market trace: broadly up and to the right, with real volatility.
const TRACE_POINTS = [
  [0, 332],
  [60, 318],
  [120, 337],
  [180, 299],
  [240, 313],
  [300, 274],
  [360, 289],
  [420, 249],
  [480, 269],
  [540, 224],
  [600, 241],
  [660, 197],
  [720, 216],
  [780, 174],
  [840, 191],
  [900, 149],
  [960, 167],
  [1020, 127],
  [1080, 143],
  [1140, 99],
  [1200, 86],
] as const;

const traceLine = TRACE_POINTS.map(([x, y]) => `${x},${y}`).join(" ");
const traceArea = `${traceLine} 1200,400 0,400`;

// The dimmer companion trace, offset downward for depth.
const ghostLine = TRACE_POINTS.map(([x, y]) => `${x},${y + 58}`).join(" ");

const HeroBackdrop = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 overflow-hidden select-none"
  >
    {/* Cool light bloom behind the headline. */}
    <div
      className="absolute left-1/2 top-[-18%] h-[70vh] w-[120vw] -translate-x-1/2"
      style={{
        background:
          "radial-gradient(50% 50% at 50% 50%, hsl(0 0% 100% / 0.06) 0%, hsl(0 0% 100% / 0.02) 45%, transparent 72%)",
      }}
    />

    {/* Drifting terminal grid. */}
    <div className="absolute inset-0 opacity-[0.55]">
      <svg className="h-full w-full" aria-hidden="true">
        <defs>
          <pattern id="hero-grid" width="60" height="60" patternUnits="userSpaceOnUse">
            <path
              d="M 60 0 L 0 0 0 60"
              fill="none"
              stroke="hsl(var(--border-hover))"
              strokeWidth="1"
            />
          </pattern>
          <linearGradient id="hero-grid-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity="0" />
            <stop offset="35%" stopColor="white" stopOpacity="0.7" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="hero-grid-mask">
            <rect width="100%" height="100%" fill="url(#hero-grid-fade)" />
          </mask>
        </defs>
        <g mask="url(#hero-grid-mask)">
          <rect
            width="100%"
            height="200%"
            fill="url(#hero-grid)"
            style={{ animation: "grid-drift 8s linear infinite" }}
          />
        </g>
      </svg>
    </div>

    {/* Price trace, drawing itself on load. */}
    <div className="absolute inset-x-0 bottom-0 h-[62%]">
      <svg
        viewBox="0 0 1200 400"
        preserveAspectRatio="none"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="trace-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity="0.07" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="trace-stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="white" stopOpacity="0.08" />
            <stop offset="55%" stopColor="white" stopOpacity="0.42" />
            <stop offset="100%" stopColor="white" stopOpacity="0.72" />
          </linearGradient>
        </defs>

        <polyline
          points={ghostLine}
          fill="none"
          stroke="white"
          strokeOpacity="0.08"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          style={{
            // @ts-expect-error -- CSS custom property consumed by trace-draw
            "--trace-length": "2400",
            strokeDasharray: 2400,
            animation: "trace-draw 3.4s cubic-bezier(0.32, 0.72, 0, 1) 0.5s backwards",
          }}
        />

        <polygon
          points={traceArea}
          fill="url(#trace-fill)"
          style={{ animation: "rise-in 1.6s ease-out 1.4s backwards" }}
        />

        <polyline
          points={traceLine}
          fill="none"
          stroke="url(#trace-stroke)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          style={{
            // @ts-expect-error -- CSS custom property consumed by trace-draw
            "--trace-length": "2400",
            strokeDasharray: 2400,
            animation: "trace-draw 2.8s cubic-bezier(0.32, 0.72, 0, 1) 0.2s backwards",
          }}
        />
      </svg>

      {/* Live marker pinned to the end of the trace. */}
      <div className="absolute right-0 top-[21.5%] h-2 w-2 -translate-x-1/2 -translate-y-1/2">
        <span
          className="absolute inset-0 rounded-full bg-foreground"
          style={{
            transformOrigin: "center",
            animation: "marker-throb 2.4s ease-out 2.6s infinite",
          }}
        />
        <span
          className="absolute inset-0 rounded-full bg-foreground"
          style={{ animation: "rise-in 0.5s ease-out 2.6s backwards" }}
        />
      </div>
    </div>

    {/* Fade the whole backdrop into the page background. */}
    <div
      className="absolute inset-x-0 bottom-0 h-40"
      style={{
        background:
          "linear-gradient(180deg, transparent 0%, hsl(var(--background) / 0.85) 60%, hsl(var(--background)) 100%)",
      }}
    />
  </div>
);

export default HeroBackdrop;
