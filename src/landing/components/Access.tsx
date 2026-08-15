import WaitlistForm from "./WaitlistForm";
import { revealClass, useReveal } from "../lib/useReveal";

const Access = () => {
  const copy = useReveal<HTMLDivElement>();
  const form = useReveal<HTMLDivElement>();

  return (
    <section id="access" className="border-t border-border">
      <div className="mx-auto max-w-6xl px-6 py-28 md:py-36">
        <div className="grid gap-12 md:grid-cols-12 md:gap-16">
          <div ref={copy.ref} className={`md:col-span-5 ${revealClass(copy.visible)}`}>
            <h2 className="display-lg text-foreground">We&rsquo;re adding the first users now.</h2>
            <p className="mt-6 max-w-md text-[17px] leading-relaxed text-muted-foreground">
              Borsa Auto is still being built, with a small group of early users shaping it. If you
              buy, sell, insure, or obsess over collector cars, tell us what you&rsquo;d want from
              it.
            </p>
          </div>

          <div ref={form.ref} className={`md:col-span-7 ${revealClass(form.visible)}`}>
            <div className="rounded-xl border border-border bg-surface p-8 md:p-10">
              <WaitlistForm />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Access;
