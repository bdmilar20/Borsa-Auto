import HeroBackdrop from "./HeroBackdrop";

/* The product preview is a real screenshot of the app dashboard, captured at
   1440x900 @1.5x. Regenerate it whenever the app's look changes — it is the
   single most load-bearing image on the site, and a stale one is obvious. */
const PREVIEW_WIDTH = 2160;
const PREVIEW_HEIGHT = 1350;

const ProductPreview = () => (
  <div
    className="relative mt-20 animate-rise-in md:mt-24"
    style={{ animationDelay: "0.45s", animationDuration: "1.1s" }}
  >
    <div className="mx-auto max-w-6xl px-6">
      <div style={{ perspective: "2400px" }}>
        <div className="origin-top" style={{ transform: "rotateX(19deg)" }}>
          {/* The mask fades the screenshot into the page instead of ending on a
              hard edge, and takes the border and shadow with it. */}
          <div
            style={{
              maskImage: "linear-gradient(to bottom, black 0%, black 38%, transparent 92%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 0%, black 38%, transparent 92%)",
            }}
          >
            <img
              src="/product-preview.png"
              width={PREVIEW_WIDTH}
              height={PREVIEW_HEIGHT}
              alt="The Borsa Auto dashboard: market movers, indexes, and a screener of collector car models with price movement."
              className="w-full rounded-xl border border-border shadow-[0_50px_140px_-30px_rgba(0,0,0,0.95)]"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
);

const Hero = () => (
  <section className="relative isolate overflow-hidden">
    <HeroBackdrop />

    <div className="relative mx-auto max-w-6xl px-6 pt-36 md:pt-44">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="display-xl animate-rise-in" style={{ animationDelay: "0.1s" }}>
          {/* Block spans rather than a hard <br> so the first line can wrap
              naturally on narrow screens instead of orphaning a word. */}
          <span className="block text-foreground">Know what it&rsquo;s worth</span>
          <span className="block text-foreground/45">before you bid.</span>
        </h1>

        <p
          className="mx-auto mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground animate-rise-in"
          style={{ animationDelay: "0.2s" }}
        >
          Borsa Auto tracks the public collector car auction market &mdash; live bids, final sale
          prices, and price history by marque and model &mdash; and turns it into the comparables
          you actually need before the hammer falls.
        </p>

        <div className="mt-10 animate-rise-in" style={{ animationDelay: "0.3s" }}>
          <a
            href="#access"
            className="inline-flex items-center justify-center rounded-md bg-foreground px-7 py-3.5 text-sm font-medium text-background transition-opacity hover:opacity-90"
          >
            Request early access
          </a>
        </div>
      </div>
    </div>

    <ProductPreview />
  </section>
);

export default Hero;
