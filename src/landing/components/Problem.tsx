const Problem = () => (
  <section className="mx-auto max-w-6xl px-6 py-28 md:py-36">
    <div className="grid gap-12 md:grid-cols-12 md:gap-16">
      <div className="md:sticky md:top-28 md:col-span-4 md:self-start">
        <p className="eyebrow">The problem</p>
      </div>

      <div className="md:col-span-8">
        <h2 className="display-lg max-w-2xl text-foreground">
          Every other asset class has a price. This one has opinions.
        </h2>

        <div className="mt-8 max-w-2xl space-y-5 text-[17px] leading-relaxed text-muted-foreground">
          <p>
            Equities have tickers. Real estate has comps. The collector car market has forum
            threads, auction house estimates, and whatever the last guy told you at Cars and
            Coffee.
          </p>
          <p>
            The data exists &mdash; it is just scattered across a dozen auction sites, buried in
            listing pages, and gone from view the moment a sale closes. Nobody has put it in one
            place and made it queryable.
          </p>
          <p className="text-foreground">So we did.</p>
        </div>
      </div>
    </div>
  </section>
);

export default Problem;
