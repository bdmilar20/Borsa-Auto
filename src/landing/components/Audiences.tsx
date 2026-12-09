import { revealClass, useReveal } from "../lib/useReveal";

/* The two sides of the market, stated plainly.
 *
 * Dealers appear under both headings on purpose. A dealer sources stock and
 * prices the stock they already hold, and those are two different jobs served
 * by the same dataset — collapsing them into one "dealer" column would hide
 * half of what the product does for them. */

type Side = {
  label: string;
  heading: string;
  who: string;
  uses: string[];
};

const SIDES: Side[] = [
  {
    label: "Buy side",
    heading: "Working out what to pay",
    who: "Collectors, private owners, and dealers sourcing stock.",
    uses: [
      "Check the comps before you bid",
      "Track what the cars in your garage are worth",
      "Find models moving against the trend",
      "Value a car for insurance or a loan",
    ],
  },
  {
    label: "Sell side",
    heading: "Working out what to ask",
    who: "Private sellers, consignors, and dealers pricing inventory.",
    uses: [
      "Set a reserve you can defend",
      "Price inventory against live comparables",
      "See how a model has moved before you list",
      "Show a buyer the sales behind your number",
    ],
  },
];

const SideCard = ({ side }: { side: Side }) => {
  const { ref, visible } = useReveal<HTMLDivElement>();

  return (
    <div ref={ref} className={`bg-background p-8 md:p-10 ${revealClass(visible)}`}>
      <p className="section-label">{side.label}</p>
      <h3 className="mt-4 text-xl font-semibold tracking-[-0.015em] text-foreground">
        {side.heading}
      </h3>
      <p className="mt-2.5 leading-relaxed text-muted-foreground">{side.who}</p>

      <ul className="mt-7 space-y-3.5 border-t border-border pt-7">
        {side.uses.map((use) => (
          <li key={use} className="flex gap-3.5 text-[15px] leading-relaxed text-foreground">
            <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-foreground/30" />
            {use}
          </li>
        ))}
      </ul>
    </div>
  );
};

const Audiences = () => {
  const heading = useReveal<HTMLHeadingElement>();

  return (
    <section id="who" className="border-t border-border">
      <div className="mx-auto max-w-7xl px-6 py-28 md:py-36 lg:px-10">
        <h2
          ref={heading.ref}
          className={`display-lg max-w-2xl text-foreground ${revealClass(heading.visible)}`}
        >
          Understand what to pay. Support what you ask.
        </h2>

        {/* Same gap-px hairline grid as the product cards, so the two sections
            read as one system rather than two treatments. */}
        <div className="mt-16 grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2">
          {SIDES.map((side) => (
            <SideCard key={side.label} side={side} />
          ))}
        </div>
      </div>
    </section>
  );
};

export default Audiences;
