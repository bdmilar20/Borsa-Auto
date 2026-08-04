import HeroBackdrop from "./HeroBackdrop";

const PILLARS = [
  { label: "Coverage", value: "Live auctions" },
  { label: "Depth", value: "Model-level history" },
  { label: "Output", value: "Real comparables" },
];

const Hero = () => (
  <section className="relative isolate overflow-hidden">
    <HeroBackdrop />

    <div className="relative mx-auto flex min-h-[92vh] max-w-6xl flex-col justify-center px-6 pb-20 pt-32">
      <p className="eyebrow animate-rise-in" style={{ animationDelay: "0.05s" }}>
        Collector Car Market Intelligence
      </p>

      <h1
        className="display-xl mt-6 max-w-4xl text-gradient-fade animate-rise-in"
        style={{ animationDelay: "0.15s" }}
      >
        {/* Block spans rather than a hard <br> so the first line can wrap
            naturally on narrow screens instead of orphaning a word. */}
        <span className="block">Know what it&rsquo;s worth</span>
        <span className="block text-amber">before you bid.</span>
      </h1>

      <p
        className="mt-7 max-w-xl text-lg leading-relaxed text-muted-foreground animate-rise-in"
        style={{ animationDelay: "0.25s" }}
      >
        Borsa Auto tracks the public collector car auction market &mdash; live bids, final sale
        prices, and price history by marque and model &mdash; and turns it into the comparables you
        actually need before the hammer falls.
      </p>

      <div
        className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center animate-rise-in"
        style={{ animationDelay: "0.35s" }}
      >
        <a
          href="#access"
          className="inline-flex items-center justify-center rounded-md bg-amber px-6 py-3 text-sm font-medium text-primary-foreground transition-all hover:opacity-90 amber-glow"
        >
          Request early access
        </a>
        <a
          href="#product"
          className="inline-flex items-center justify-center rounded-md border border-border px-6 py-3 text-sm font-medium text-foreground transition-colors hover:border-border-hover hover:bg-surface"
        >
          See what it does
        </a>
      </div>

      <dl
        className="mt-16 grid max-w-2xl grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3 animate-rise-in"
        style={{ animationDelay: "0.45s" }}
      >
        {PILLARS.map((pillar) => (
          <div key={pillar.label} className="bg-surface px-5 py-4">
            <dt className="eyebrow">{pillar.label}</dt>
            <dd className="mt-1.5 text-sm font-medium text-foreground">{pillar.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  </section>
);

export default Hero;
