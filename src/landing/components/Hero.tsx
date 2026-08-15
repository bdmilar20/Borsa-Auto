import HeroBackdrop from "./HeroBackdrop";

/* The product preview is a real screenshot of the app dashboard, captured at
   1440x900 @1.5x. Regenerate it whenever the app's look changes — it is the
   single most load-bearing image on the site, and a stale one is obvious. */
const PREVIEW_WIDTH = 2160;
const PREVIEW_HEIGHT = 1350;

// Mask stops taken from the reference implementation. The fade is what pushes
// the screenshot back — the blur is only a light assist, not the mechanism.
const FADE_DOWN = "linear-gradient(to bottom, black 50%, transparent 100%)";
const FADE_RIGHT = "linear-gradient(to right, black 50%, transparent 100%)";

/* Deliberately a glimpse, not a product shot: raked back in perspective, skewed
   so the left edge runs on a diagonal, bled off the right of the viewport, and
   faded out on two axes. The slight blur and reduced opacity push it behind the
   copy — it should register as "there is a real product here", not invite
   reading. The parent section is `overflow-hidden`, which contains the bleed. */
const ProductPreview = () => (
  <div
    className="relative -mt-4 animate-rise-in md:-mt-8"
    style={{
      animationDelay: "0.45s",
      animationDuration: "1.2s",
      maskImage: FADE_DOWN,
      WebkitMaskImage: FADE_DOWN,
    }}
  >
    <div
      className="-mr-24 pl-8 sm:pl-16 lg:-mr-56 lg:pl-56"
      style={{
        perspective: "1200px",
        maskImage: FADE_RIGHT,
        WebkitMaskImage: FADE_RIGHT,
      }}
    >
      <div style={{ transform: "rotateX(20deg)" }}>
        <div className="relative skew-x-[.36rad] opacity-90 blur-[1px] lg:h-[44rem]">
          <img
            src="/product-preview.png"
            width={PREVIEW_WIDTH}
            height={PREVIEW_HEIGHT}
            alt="A glimpse of the Borsa Auto dashboard: market movers, indexes, and a screener of collector car models with price movement."
            className="w-full rounded-xl border border-border"
          />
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
          <span className="block text-foreground">Institutional financial data</span>
          <span className="block text-foreground/45">for a new market.</span>
        </h1>

        {/* The headline no longer says "cars", so this paragraph has to, in its
            first line. Nothing above the fold identifies the market otherwise. */}
        <p
          className="mx-auto mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground animate-rise-in"
          style={{ animationDelay: "0.2s" }}
        >
          The collector car market reprices every week and still runs on annual price guides.
          Borsa Auto tracks the public auction record: live bids, final sale prices, and price
          history by marque and model.
        </p>

        <div className="mt-10 animate-rise-in" style={{ animationDelay: "0.3s" }}>
          <a
            href="#access"
            className="inline-flex items-center justify-center rounded-md bg-foreground px-7 py-3.5 text-sm font-medium text-background transition-opacity hover:opacity-90"
          >
            Request access
          </a>
        </div>
      </div>
    </div>

    <ProductPreview />
  </section>
);

export default Hero;
