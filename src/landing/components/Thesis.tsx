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

const Thesis = () => (
  <section id="thesis" className="rule-top">
    <div className="mx-auto max-w-6xl px-6 py-28 md:py-36">
      <div className="grid gap-14 md:grid-cols-12 md:gap-16">
        <div className="md:sticky md:top-28 md:col-span-4 md:self-start">
          <p className="eyebrow">The thesis</p>
          <h2 className="display-lg mt-5 text-foreground">
            Why now.
          </h2>
        </div>

        <div className="md:col-span-8">
          <ol className="space-y-px overflow-hidden rounded-xl border border-border bg-border">
            {POINTS.map((point, i) => (
              <li key={point.heading} className="bg-background p-8 md:p-10">
                <div className="flex gap-6">
                  <span className="font-mono-num text-sm text-amber/70">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
                      {point.heading}
                    </h3>
                    <p className="mt-2.5 max-w-xl leading-relaxed text-muted-foreground">
                      {point.body}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          {/*
            FOUNDER NOTE — PLACEHOLDER, REPLACE BEFORE SHARING THE LINK.
            This is the highest-leverage paragraph on the page and it has to be
            yours: why you personally started building this, in your own words.
            The bracketed text below is intentionally conspicuous so it cannot
            be shipped by accident.
          */}
          <figure className="mt-10 rounded-xl border border-border bg-surface p-8 md:p-10">
            <figcaption className="eyebrow">From the founder</figcaption>
            <blockquote className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
              [REPLACE ME &mdash; two or three sentences on why you started building Borsa Auto.
              What you were trying to value, what you couldn&rsquo;t find, and why you decided to
              build the thing you wanted to exist.]
            </blockquote>
            <p className="mt-6 text-sm font-medium text-foreground">
              Braeden Milar
              <span className="ml-2 font-normal text-muted-foreground">Founder, Borsa Auto</span>
            </p>
          </figure>
        </div>
      </div>
    </div>
  </section>
);

export default Thesis;
