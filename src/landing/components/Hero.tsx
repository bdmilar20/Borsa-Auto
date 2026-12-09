import HeroBackdrop from "./HeroBackdrop";
import { SIGNUP_URL } from "../config";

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
            className="w-full border border-border"
          />
        </div>
      </div>
    </div>
  </div>
);

const Hero = () => (
  <section className="relative isolate overflow-hidden">
    <HeroBackdrop />

    <div className="relative mx-auto max-w-7xl px-6 pt-36 md:pt-44 lg:px-10">
      <div className="mx-auto max-w-3xl text-center">
        <p className="section-label animate-rise-in">Collector car market data</p>
        <h1 className="display-xl mt-6 animate-rise-in" style={{ animationDelay: "0.1s" }}>
          {/* Block spans rather than a hard <br> so the first line can wrap
              naturally on narrow screens instead of orphaning a word. */}
          <span className="block text-foreground">Market intelligence</span>
          <span className="block text-foreground/45">for collector cars.</span>
        </h1>

        <p
          className="mx-auto mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground animate-rise-in"
          style={{ animationDelay: "0.2s" }}
        >
          Borsa Auto turns public auction results into monthly prices for thousands of models,
          and rolls the market into one index. Research a car the way you would a stock.
        </p>

        <div
          className="mt-10 flex flex-col items-center justify-center gap-3 animate-rise-in sm:flex-row"
          style={{ animationDelay: "0.3s" }}
        >
          <a
            href={SIGNUP_URL}
            className="label-mono inline-flex w-full items-center justify-center bg-foreground px-7 py-3.5 text-background transition-opacity hover:opacity-90 sm:w-auto"
          >
            Get started free
          </a>
          <a
            href="#index"
            className="label-mono inline-flex w-full items-center justify-center border border-border px-7 py-3.5 text-foreground transition-colors hover:border-border-hover sm:w-auto"
          >
            See the index
          </a>
        </div>
      </div>
    </div>

    <ProductPreview />
  </section>
);

export default Hero;
