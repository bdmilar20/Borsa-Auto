import { revealClass, useReveal } from "../lib/useReveal";

const POINTS = [
  {
    heading: "The buyers changed",
    body: "Collector cars are being bought as assets by people who are used to seeing a chart before they commit capital. The market never gave them one.",
  },
  {
    heading: "The data went public",
    body: "Online auctions put final sale prices, bid histories, and condition reports on the open web. That is a dataset — it has just never been treated as one.",
  },
  {
    heading: "The tooling never followed",
    body: "Price guides still publish annual estimates for a market that reprices weekly. The gap between what is knowable and what is available is the whole opportunity.",
  },
];

const Point = ({ index, heading, body }: { index: number; heading: string; body: string }) => {
  const { ref, visible } = useReveal<HTMLLIElement>();

  return (
    <li ref={ref} className={`border-t border-border py-10 first:border-t-0 first:pt-0 ${revealClass(visible)}`}>
      <div className="flex gap-6">
        <span className="font-mono-num pt-1 text-sm text-muted-foreground">{index}</span>
        <div>
          <h3 className="text-lg font-semibold tracking-[-0.015em] text-foreground">{heading}</h3>
          <p className="mt-2.5 max-w-xl leading-relaxed text-muted-foreground">{body}</p>
        </div>
      </div>
    </li>
  );
};

const Thesis = () => {
  const heading = useReveal<HTMLHeadingElement>();
  const quote = useReveal<HTMLElement>();

  return (
    <section id="thesis" className="border-t border-border">
      <div className="mx-auto max-w-6xl px-6 py-28 md:py-36">
        <div className="grid gap-14 md:grid-cols-12 md:gap-16">
          {/* Not sticky: with three short points the heading ends up parked
              next to the founder quote, which reads as a layout bug. */}
          <div className="md:col-span-4">
            <h2
              ref={heading.ref}
              className={`display-lg text-foreground ${revealClass(heading.visible)}`}
            >
              Why now.
            </h2>
          </div>

          <div className="md:col-span-8">
            <ol>
              {POINTS.map((point, i) => (
                <Point key={point.heading} index={i + 1} {...point} />
              ))}
            </ol>

            {/*
              FOUNDER NOTE — PLACEHOLDER, REPLACE BEFORE SHARING THE LINK.
              This is the highest-leverage paragraph on the page and it has to be
              yours: why you personally started building this, in your own words.
              The bracketed text below is intentionally conspicuous so it cannot
              be shipped by accident.
            */}
            <figure
              ref={quote.ref}
              className={`mt-6 rounded-xl border border-border bg-surface p-8 md:p-10 ${revealClass(
                quote.visible,
              )}`}
            >
              <blockquote className="text-[17px] leading-relaxed text-muted-foreground">
                [REPLACE ME &mdash; two or three sentences on why you started building Borsa Auto.
                What you were trying to value, what you couldn&rsquo;t find, and why you decided to
                build the thing you wanted to exist.]
              </blockquote>
              <figcaption className="mt-6 text-sm font-medium text-foreground">
                Braeden Milar
                <span className="ml-2 font-normal text-muted-foreground">Founder, Borsa Auto</span>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Thesis;
