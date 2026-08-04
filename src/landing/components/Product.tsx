import type { ReactNode } from "react";

/* Abstract product visuals. These are illustrations of shape and rhythm, not
   screenshots — none of them render a figure that could be read as a claim
   about real data. Swap in real screenshots when you're happy to show them. */

const TapeVisual = () => (
  <svg viewBox="0 0 240 120" className="h-full w-full" aria-hidden="true">
    {[0, 1, 2, 3, 4].map((row) => (
      <g key={row} transform={`translate(0 ${row * 24 + 6})`}>
        <circle
          cx="6"
          cy="8"
          r="2.5"
          fill="hsl(var(--amber))"
          opacity={row === 1 ? 1 : 0.25}
          style={row === 1 ? { animation: "trace-pulse 1.8s ease-in-out infinite" } : undefined}
        />
        <rect x="18" y="4" width={[86, 64, 96, 72, 58][row]} height="8" rx="2" fill="hsl(var(--muted))" />
        <rect
          x="150"
          y="4"
          width={[52, 68, 40, 60, 46][row]}
          height="8"
          rx="2"
          fill={row === 1 ? "hsl(var(--amber) / 0.5)" : "hsl(var(--border-hover))"}
        />
      </g>
    ))}
  </svg>
);

const HistoryVisual = () => (
  <svg viewBox="0 0 240 120" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="hist-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="hsl(var(--amber))" stopOpacity="0.22" />
        <stop offset="100%" stopColor="hsl(var(--amber))" stopOpacity="0" />
      </linearGradient>
    </defs>
    {[24, 52, 80].map((y) => (
      <line key={y} x1="0" y1={y} x2="240" y2={y} stroke="hsl(var(--border))" strokeWidth="1" />
    ))}
    <polygon
      points="8,88 40,74 72,80 104,56 136,64 168,38 200,44 232,22 232,108 8,108"
      fill="url(#hist-fill)"
    />
    <polyline
      points="8,88 40,74 72,80 104,56 136,64 168,38 200,44 232,22"
      fill="none"
      stroke="hsl(var(--amber))"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {[
      [40, 74],
      [104, 56],
      [168, 38],
      [232, 22],
    ].map(([cx, cy]) => (
      <circle key={cx} cx={cx} cy={cy} r="2.5" fill="hsl(var(--background))" stroke="hsl(var(--amber))" strokeWidth="1.5" />
    ))}
  </svg>
);

const CompsVisual = () => {
  const dots = [
    [30, 82, false], [58, 66, false], [44, 94, false], [86, 58, true], [98, 70, true],
    [112, 52, true], [126, 66, true], [140, 46, true], [72, 34, false], [160, 78, false],
    [186, 40, false], [204, 62, false], [22, 52, false], [214, 88, false], [150, 92, false],
  ] as const;

  return (
    <svg viewBox="0 0 240 120" className="h-full w-full" aria-hidden="true">
      <rect x="76" y="36" width="76" height="46" rx="6" fill="hsl(var(--amber) / 0.07)" stroke="hsl(var(--amber) / 0.35)" strokeWidth="1" strokeDasharray="3 3" />
      {dots.map(([cx, cy, inCluster], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={inCluster ? 4 : 3}
          fill={inCluster ? "hsl(var(--amber))" : "hsl(var(--muted-foreground))"}
          opacity={inCluster ? 0.95 : 0.35}
        />
      ))}
    </svg>
  );
};

const GarageVisual = () => (
  <svg viewBox="0 0 240 120" className="h-full w-full" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <g key={i} transform={`translate(${i * 14} ${i * 12})`}>
        <rect
          x="24"
          y="16"
          width="150"
          height="64"
          rx="8"
          fill="hsl(var(--surface))"
          stroke={i === 2 ? "hsl(var(--amber) / 0.5)" : "hsl(var(--border-hover))"}
          strokeWidth="1"
        />
        {i === 2 && (
          <>
            <rect x="38" y="30" width="64" height="7" rx="2" fill="hsl(var(--muted))" />
            <rect x="38" y="46" width="42" height="14" rx="3" fill="hsl(var(--amber) / 0.45)" />
            <polyline
              points="118,60 128,52 138,56 148,42 158,46"
              fill="none"
              stroke="hsl(var(--up))"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </g>
    ))}
  </svg>
);

type Feature = {
  eyebrow: string;
  title: string;
  body: string;
  visual: ReactNode;
  wide?: boolean;
};

const FEATURES: Feature[] = [
  {
    eyebrow: "01 / Live tape",
    title: "Watch the market move in real time",
    body: "Every active auction in one continuously updating tape — current bid, time remaining, and reserve status, without twelve browser tabs open.",
    visual: <TapeVisual />,
    wide: true,
  },
  {
    eyebrow: "02 / Price history",
    title: "See where a model has actually traded",
    body: "Sale prices charted over time, by marque, model, and generation — so you can tell a trend from a single loud result.",
    visual: <HistoryVisual />,
  },
  {
    eyebrow: "03 / Comparables",
    title: "Find the cars that are genuinely like yours",
    body: "Narrow by year, spec, mileage, and condition until what's left is a real comp set instead of a make-and-model guess.",
    visual: <CompsVisual />,
  },
  {
    eyebrow: "04 / Your garage",
    title: "Track what you own, watch what you want",
    body: "Follow the cars in your collection and the ones you're circling, and know where they stand the moment something comparable sells.",
    visual: <GarageVisual />,
    wide: true,
  },
];

const Product = () => (
  <section id="product" className="rule-top bg-surface/20">
    <div className="mx-auto max-w-6xl px-6 py-28 md:py-36">
      <div className="max-w-2xl">
        <p className="eyebrow">The product</p>
        <h2 className="display-lg mt-5 text-foreground">
          A terminal for a market that never had one.
        </h2>
      </div>

      <div className="mt-16 grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2">
        {FEATURES.map((feature) => (
          <article
            key={feature.eyebrow}
            className={`group flex flex-col bg-background p-8 transition-colors hover:bg-surface/60 md:p-10 ${
              feature.wide ? "md:col-span-2" : ""
            }`}
          >
            <div
              className={
                feature.wide
                  ? "grid items-center gap-10 md:grid-cols-2"
                  : "flex h-full flex-col"
              }
            >
              {/* Grows on the narrow cards so their visuals bottom-align in the
                  grid row regardless of body-copy length. */}
              <div className={feature.wide ? undefined : "flex-1"}>
                <p className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-amber/80">
                  {feature.eyebrow}
                </p>
                <h3 className="mt-4 text-xl font-semibold tracking-[-0.015em] text-foreground">
                  {feature.title}
                </h3>
                <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">{feature.body}</p>
              </div>

              <div
                className={`mt-8 h-32 shrink-0 overflow-hidden rounded-lg border border-border bg-surface p-4 transition-colors group-hover:border-border-hover ${
                  feature.wide ? "md:mt-0 md:h-40" : ""
                }`}
              >
                {feature.visual}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  </section>
);

export default Product;
