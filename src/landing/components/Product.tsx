import { DASHBOARD_URL } from "../config";
import { revealClass, useReveal } from "../lib/useReveal";

/* Crops of the real dashboard capture (public/product-preview.webp, 2160x1680).
   Regenerate the capture whenever the app's look changes; the crop boxes below
   are in that image's pixels. Only features that exist today are described. */
const IMG_W = 2160;
const IMG_H = 1680;

type CropBox = { x: number; y: number; w: number; h: number };

const Frame = ({ box, label }: { box: CropBox; label: string }) => (
  <div className="overflow-hidden border border-border bg-surface">
    <div className="flex items-center gap-1.5 border-b border-border px-3 py-2" aria-hidden>
      <span className="h-1.5 w-1.5 bg-border-hover" />
      <span className="h-1.5 w-1.5 bg-border-hover" />
      <span className="h-1.5 w-1.5 bg-border-hover" />
    </div>
    <div
      role="img"
      aria-label={label}
      style={{
        aspectRatio: `${box.w} / ${box.h}`,
        backgroundImage: "url(/product-preview.webp)",
        backgroundRepeat: "no-repeat",
        backgroundSize: `${(IMG_W / box.w) * 100}% auto`,
        backgroundPosition: `${(box.x / (IMG_W - box.w)) * 100}% ${(box.y / (IMG_H - box.h)) * 100}%`,
      }}
    />
  </div>
);

const PANELS = [
  {
    n: "01",
    title: "Read the market in one number",
    body: "The Borsa Collector Car Index sits at the top of the dashboard, with the window you choose driving every change on the page. Each percentage is computed from the price history drawn beside it.",
    box: { x: 48, y: 192, w: 1370, h: 906 },
    label: "Dashboard: the headline index chart with its latest level, one-year change and twelve-month sales.",
  },
  {
    n: "02",
    title: "Screen for what is moving",
    body: "Market movers, segment indexes, a heat map and a sortable screener rank every priced model by its change, so a trend is easy to tell from one loud result.",
    box: { x: 48, y: 1116, w: 1370, h: 528 },
    label: "Dashboard: market movers, the largest gainers and decliners with price and one-year change.",
  },
  {
    n: "03",
    title: "Follow the models you care about",
    body: "Star a model to keep its price and change on your dashboard; until you do, the watchlist shows the models that trade most often. Search any make, model or year, and open its page for the monthly price and the individual results behind it.",
    box: { x: 1436, y: 192, w: 676, h: 470 },
    label: "Dashboard: watchlist rows with each model's price, one-year change, sparkline and a star to follow it.",
  },
] as const;

const Panel = ({ panel }: { panel: (typeof PANELS)[number] }) => {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={`grid gap-8 border-t border-border py-12 lg:grid-cols-12 lg:gap-16 lg:py-16 ${revealClass(visible)}`}>
      <div className="lg:col-span-4">
        <p className="section-label">{panel.n}</p>
        <h3 className="mt-4 text-2xl font-medium tracking-[-0.02em] text-foreground">{panel.title}</h3>
        <p className="mt-4 leading-relaxed text-muted-foreground">{panel.body}</p>
      </div>
      <div className="lg:col-span-8">
        <Frame box={panel.box} label={panel.label} />
      </div>
    </div>
  );
};

const Product = () => {
  const heading = useReveal<HTMLDivElement>();
  return (
    <section id="product" className="py-20 md:py-28">
      <div className="shell">
        <div ref={heading.ref} className={`flex flex-col justify-between gap-6 pb-12 md:flex-row md:items-end ${revealClass(heading.visible)}`}>
          <div>
            <p className="section-label">What you get</p>
            <h2 className="display-lg mt-4 max-w-2xl text-foreground">The collector car market, in one terminal.</h2>
          </div>
          <a href={DASHBOARD_URL} className="label-mono inline-flex min-h-10 items-center text-foreground underline-offset-4 hover:underline">
            Open the dashboard →
          </a>
        </div>
        {PANELS.map((panel) => (
          <Panel key={panel.n} panel={panel} />
        ))}
      </div>
    </section>
  );
};

export default Product;
