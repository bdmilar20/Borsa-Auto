import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import MakeMark from "@/components/shared/MakeMark";
import PanelMessage from "@/components/shared/PanelMessage";
import type { DormantModel, ModelFamily } from "@/lib/marketModel";
import { formatCount } from "@/lib/marketMetrics";
import { formatDay } from "@/lib/timeAxis";

/**
 * The page of a model with no sale in the five-year window every price covers
 * (`DormantModel`). It shows when the model last sold and where its family is,
 * and no price: a median carried over five years would not be today's.
 */
const DormantModelView = ({ model, family }: { model: DormantModel; family: ModelFamily | null }) => {
  const name = `${model.make} ${model.model}`;
  const years = model.yearStart === model.yearEnd ? `${model.yearStart}` : `${model.yearStart}–${model.yearEnd}`;
  const parent = family && family.id !== model.id ? family : null;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
        <Link to="/dashboard" className="transition-colors hover:text-foreground">Dashboard</Link>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
        <Link to={`/brand/${encodeURIComponent(model.make)}`} className="transition-colors hover:text-foreground">{model.make}</Link>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
        {parent && (
          <>
            <Link to={`/car/${parent.id}`} className="transition-colors hover:text-foreground">{parent.name}</Link>
            <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
          </>
        )}
        <span aria-current="page" className="text-foreground">{model.model}</span>
      </nav>

      <div className="mb-6 flex min-w-0 items-start gap-4">
        <MakeMark make={model.make} size="lg" className="mt-1" />
        <div className="min-w-0">
          <h1 className="font-display text-[26px] leading-tight text-foreground sm:text-[32px]">{name}</h1>
          {model.yearStart > 0 && <p className="text-sm text-muted-foreground">{years}</p>}
        </div>
      </div>

      <PanelMessage className="text-left sm:text-center">
        No {name} has sold on Bring a Trailer in the last five years, the window every price here covers, so
        there is no current median.
        {model.lastSaleDate &&
          ` The last of its ${formatCount(model.totalSales)} ${model.totalSales === 1 ? "sale" : "sales"} was on ${formatDay(model.lastSaleDate)}.`}
        {parent && (
          <>
            {" "}
            <Link to={`/car/${parent.id}`} className="underline underline-offset-2 hover:text-highlight">
              Other {parent.name} variants
            </Link>
          </>
        )}
      </PanelMessage>
    </>
  );
};

export default DormantModelView;
