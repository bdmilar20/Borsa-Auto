/* ---------------------------------------------------------------------------
 * HERO ANIMATION SLOT
 *
 * A self-contained decorative layer: takes no props, renders behind the hero
 * copy, and nothing else imports from it. Replace the body wholesale to swap in
 * an animation built elsewhere; Hero.tsx keeps working untouched.
 *
 * Now that the hero carries a real product screenshot, this is deliberately
 * quiet — it used to draw its own price chart, which competed with the actual
 * chart in the screenshot. Ambient grid and light only.
 *
 * Constraints worth preserving in any replacement:
 *   - absolutely positioned, `pointer-events-none`, `aria-hidden`
 *   - monotone: greys and white only. Green and red are reserved site-wide for
 *     appreciation and depreciation and mean nothing decoratively
 *   - must not compete with the product preview below the fold line
 *   - honours `prefers-reduced-motion` (landing.css disables the keyframes)
 * ------------------------------------------------------------------------- */

const HeroBackdrop = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 select-none overflow-hidden"
  >
    {/* Cool light bloom behind the headline. */}
    <div
      className="absolute left-1/2 top-[-25%] h-[75vh] w-[130vw] -translate-x-1/2"
      style={{
        background:
          "radial-gradient(50% 50% at 50% 50%, hsl(0 0% 100% / 0.07) 0%, hsl(0 0% 100% / 0.02) 45%, transparent 72%)",
      }}
    />

    {/* Drifting terminal grid, faded top and bottom. */}
    <div className="absolute inset-0 opacity-50">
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
            <stop offset="30%" stopColor="white" stopOpacity="0.6" />
            <stop offset="70%" stopColor="white" stopOpacity="0" />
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
  </div>
);

export default HeroBackdrop;
