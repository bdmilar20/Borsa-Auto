import HeroBackdrop from "./HeroBackdrop";

const Hero = () => (
  <section className="relative isolate overflow-hidden">
    <HeroBackdrop />

    <div className="relative mx-auto flex min-h-[88vh] max-w-6xl flex-col justify-center px-6 pb-24 pt-32">
      <h1 className="display-xl max-w-4xl animate-rise-in" style={{ animationDelay: "0.1s" }}>
        {/* Block spans rather than a hard <br> so the first line can wrap
            naturally on narrow screens instead of orphaning a word. */}
        <span className="block text-foreground">Know what it&rsquo;s worth</span>
        <span className="block text-foreground/40">before you bid.</span>
      </h1>

      <p
        className="mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground animate-rise-in"
        style={{ animationDelay: "0.2s" }}
      >
        Borsa Auto tracks the public collector car auction market &mdash; live bids, final sale
        prices, and price history by marque and model &mdash; and turns it into the comparables you
        actually need before the hammer falls.
      </p>

      <div
        className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center animate-rise-in"
        style={{ animationDelay: "0.3s" }}
      >
        <a
          href="#access"
          className="inline-flex items-center justify-center rounded-md bg-foreground px-6 py-3 text-sm font-medium text-background transition-opacity hover:opacity-90"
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
    </div>
  </section>
);

export default Hero;
