import WaitlistForm from "./WaitlistForm";

const Access = () => (
  <section id="access" className="rule-top bg-surface/20">
    <div className="mx-auto max-w-6xl px-6 py-28 md:py-36">
      <div className="grid gap-12 md:grid-cols-12 md:gap-16">
        <div className="md:col-span-5">
          <p className="eyebrow">Early access</p>
          <h2 className="display-lg mt-5 text-foreground">
            We&rsquo;re onboarding a first group of users.
          </h2>
          <p className="mt-6 max-w-md text-[17px] leading-relaxed text-muted-foreground">
            Borsa Auto is in active development and we&rsquo;re working closely with a small number
            of early users to get it right. If you buy, sell, insure, or simply obsess over
            collector cars, tell us what you&rsquo;d want from it.
          </p>
        </div>

        <div className="md:col-span-7">
          <div className="rounded-xl border border-border bg-background p-8 md:p-10">
            <WaitlistForm />
          </div>
        </div>
      </div>
    </div>
  </section>
);

export default Access;
