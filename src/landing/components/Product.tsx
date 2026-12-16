import { DASHBOARD_URL, DATA_QUALITY_URL, MARKET_BRIEF_URL } from "../config";
import { revealClass, useReveal } from "@/hooks/use-reveal";

/* Crops of real captures of the app (public/landing/*.webp), made by
   scripts/screenshots/ against production data. Regenerate them whenever the app's
   look changes; the crop boxes are in each image's own pixels. Only features that
   exist today are described. */

type Shot = { src: string; w: number; h: number };
type CropBox = { x: number; y: number; w: number; h: number };

const SHOTS = {
  dashboard: { src: "/landing/dashboard.webp", w: 2160, h: 1680 },
  car: { src: "/landing/car-page.webp", w: 2160, h: 1350 },
  research: { src: "/landing/research-brief.webp", w: 2160, h: 1350 },
  data: { src: "/landing/data-quality.webp", w: 2160, h: 1350 },
} satisfies Record<string, Shot>;

/* The image is scaled so the box fills the frame's width, then shifted so the
   box's corner sits at the frame's corner. Percent offsets keep it fluid. */
const Frame = ({ shot, box, label }: { shot: Shot; box: CropBox; label: string }) => (
  <div className="overflow-hidden border border-border bg-surface">
    <div className="flex items-center gap-1.5 border-b border-border px-3 py-2" aria-hidden>
      <span className="h-1.5 w-1.5 bg-border-hover" />
      <span className="h-1.5 w-1.5 bg-border-hover" />
      <span className="h-1.5 w-1.5 bg-border-hover" />
    </div>
    <div className="relative overflow-hidden" style={{ aspectRatio: `${box.w} / ${box.h}` }}>
      <img
        src={shot.src}
        alt={label}
        width={shot.w}
        height={shot.h}
        loading="lazy"
        decoding="async"
        className="absolute max-w-none"
        style={{
          width: `${(shot.w / box.w) * 100}%`,
          height: "auto",
          left: `${(-box.x / box.w) * 100}%`,
          top: `${(-box.y / box.h) * 100}%`,
        }}
      />
    </div>
  </div>
);

type PanelSpec = {
  n: string;
  title: string;
  body: string;
  shot: Shot;
  box: CropBox;
  label: string;
  link?: { href: string; text: string };
};

const PANELS: PanelSpec[] = [
  {
    n: "01",
    title: "Read the market in one number",
    body: "The Borsa Collector Car Index sits at the top of the dashboard beside eight segment indexes, by country and price tier. The window you choose drives every change on the page, and each percentage is computed from the price history drawn beside it.",
    shot: SHOTS.dashboard,
    box: { x: 48, y: 192, w: 1370, h: 906 },
    label: "Dashboard: the headline index chart with its latest level, one-year change and twelve-month sales.",
  },
  {
    n: "02",
    title: "Screen for what is moving",
    body: "Market movers, a heat map and a sortable screener rank every priced model by its change. A model needs enough sales at both ends of the window to appear, so a trend is easy to tell from one loud result. Drag the panels into the layout you want.",
    shot: SHOTS.dashboard,
    box: { x: 48, y: 1116, w: 1370, h: 528 },
    label: "Dashboard: market movers, the largest gainers and decliners with price and one-year change.",
  },
  {
    n: "03",
    title: "Every sale behind every price",
    body: "Each model page plots its monthly median over the individual results it comes from, with comparable sales, what mileage, gearbox and model year are worth for that model, and a licensed photo. Star a model to follow it, or add your own car to a garage marked to market.",
    shot: SHOTS.car,
    box: { x: 24, y: 110, w: 2112, h: 1000 },
    label: "Car page for the Porsche 996 911 Carrera: median price, twelve-month stats and a chart of every sale over five years.",
  },
  {
    n: "04",
    title: "Market briefs you can share",
    body: "A brief for every make that sells a hundred cars a year, for each segment and for every month: volume, sell-through, median price, top sales and the biggest movers, with a short summary written from those figures. Public and printable, no account needed.",
    shot: SHOTS.research,
    box: { x: 150, y: 110, w: 1860, h: 750 },
    label: "Porsche market brief: a summary paragraph and the index, volume, sell-through, median and sold value for the year.",
    link: { href: MARKET_BRIEF_URL, text: "Read this month's market brief →" },
  },
  {
    n: "05",
    title: "See exactly what is counted",
    body: "The data quality report follows every Bring a Trailer result from ingest to index, gives the reason each excluded lot was left out, and shows whether each stage of the pipeline ran on schedule.",
    shot: SHOTS.data,
    box: { x: 230, y: 220, w: 1600, h: 568 },
    label: "Data quality report: results ingested, sold, priced and in the index base.",
    link: { href: DATA_QUALITY_URL, text: "Open the data quality report →" },
  },
];

const Panel = ({ panel }: { panel: PanelSpec }) => {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={`grid gap-8 border-t border-border py-12 lg:grid-cols-12 lg:gap-16 lg:py-16 ${revealClass(visible)}`}>
      <div className="lg:col-span-4">
        <p className="section-label">{panel.n}</p>
        <h3 className="mt-4 text-2xl font-medium tracking-[-0.02em] text-foreground">{panel.title}</h3>
        <p className="mt-4 leading-relaxed text-muted-foreground">{panel.body}</p>
        {panel.link && (
          <a href={panel.link.href} className="label-mono mt-6 inline-flex min-h-10 items-center text-foreground underline-offset-4 hover:underline">
            {panel.link.text}
          </a>
        )}
      </div>
      <div className="lg:col-span-8">
        <Frame shot={panel.shot} box={panel.box} label={panel.label} />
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
