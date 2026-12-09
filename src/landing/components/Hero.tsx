import { useCollectorIndex } from "@/lib/auctionsQueries";
import { BASE_LABEL } from "@/lib/collectorIndex";
import { DATA_SOURCE_NAME, METHODOLOGY_URL, SIGNUP_URL } from "../config";
import { lazy, Suspense } from "react";

// The chart pulls in Recharts; load it as its own chunk so the headline, copy
// and CTAs paint first.
const IndexStockChart = lazy(() => import("@/components/charts/IndexStockChart"));

const Skeleton = () => <div className="h-[440px] animate-pulse bg-muted/40" aria-hidden />;

const delay = (s: number) => ({ animationDelay: `${s}s` });

/* Headline, then the live index as the proof: the number and chart are read
   from the same view as the app's dashboard. If the read fails the panel is
   dropped rather than shown empty. */
const Hero = () => {
  const { data: index, isLoading, isError } = useCollectorIndex();
  const showPanel = isLoading || (!isError && !!index);

  return (
    <section className="relative border-b border-border pb-20 pt-32 md:pb-28 md:pt-40">
      <div className="shell">
        <p className="section-label inline-flex animate-rise-in items-center gap-2.5">
          <span aria-hidden className="h-1.5 w-1.5 animate-pulse-dot bg-foreground" />
          Live · refreshed hourly
        </p>

        <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:items-end lg:gap-16">
          <h1 className="display-xl animate-rise-in lg:col-span-8" style={delay(0.08)}>
            <span className="block text-foreground">Market intelligence</span>
            <span className="block text-foreground/45">for collector cars.</span>
          </h1>
          <div className="animate-rise-in lg:col-span-4" style={delay(0.16)}>
            <p className="text-[17px] leading-relaxed text-muted-foreground">
              Borsa Auto turns completed {DATA_SOURCE_NAME} auctions into a monthly price for every
              model that trades often enough to price, and rolls the market into one index.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={SIGNUP_URL} className="btn-primary">
                Get started free
              </a>
              <a href={METHODOLOGY_URL} className="btn-secondary">
                How the index works
              </a>
            </div>
          </div>
        </div>

        {showPanel && (
          <div
            className="mt-16 animate-rise-in border border-border bg-surface p-5 sm:p-8 md:mt-20"
            style={delay(0.3)}
          >
            {index ? (
              <Suspense fallback={<Skeleton />}>
                <IndexStockChart
                  index={index}
                  levelTestId="landing-index-level"
                  rangeOptions={["1Y", "5Y", "All"]}
                  height="h-[300px] sm:h-[360px]"
                />
              </Suspense>
            ) : (
              <Skeleton />
            )}
            <p className="mt-5 border-t border-border pt-4 font-mono-num text-[11px] leading-relaxed text-muted-foreground">
              Source: {DATA_SOURCE_NAME} sold results · hammer price, nominal USD · 100 ={" "}
              {BASE_LABEL}
            </p>
          </div>
        )}
      </div>
    </section>
  );
};

export default Hero;
