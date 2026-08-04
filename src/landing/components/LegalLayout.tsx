import { useEffect, type ReactNode } from "react";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";

type Props = {
  title: string;
  updated: string;
  children: ReactNode;
};

const LegalLayout = ({ title, updated, children }: Props) => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 pb-28 pt-36">
        <p className="eyebrow">Legal</p>
        <h1 className="display-lg mt-4 text-foreground">{title}</h1>
        <p className="mt-4 font-mono-num text-xs uppercase tracking-[0.12em] text-muted-foreground">
          Last updated {updated}
        </p>

        <div className="mt-14 space-y-10">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
};

export const LegalSection = ({ heading, children }: { heading: string; children: ReactNode }) => (
  <section>
    <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">{heading}</h2>
    <div className="mt-3 space-y-4 leading-relaxed text-muted-foreground [&_a]:text-amber [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
      {children}
    </div>
  </section>
);

export default LegalLayout;
