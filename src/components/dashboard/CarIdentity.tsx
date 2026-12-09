import MakeMark from "@/components/shared/MakeMark";
import { describe } from "@/lib/carContext";
import type { MarketModel } from "@/lib/marketModel";
import { cn } from "@/lib/utils";

/**
 * Who a row is about: make mark, name, and the one-line context (era, segment,
 * country). Every car row on the dashboard starts with this, so a model is
 * recognisable the same way in the watchlist, the movers and the screener.
 */
const CarIdentity = ({
  car,
  className,
  markSize = "sm",
  wrapName = false,
}: {
  car: Pick<MarketModel, "make" | "model" | "yearStart" | "yearEnd">;
  className?: string;
  markSize?: "sm" | "md";
  /** Below `sm`, let the name wrap to two lines instead of truncating (narrow list rows). */
  wrapName?: boolean;
}) => (
  <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
    <MakeMark make={car.make} size={markSize} className="rounded-sm" />
    <span className="min-w-0">
      <span
        className={cn(
          "block truncate text-[13px] leading-tight text-foreground",
          wrapName && "max-sm:line-clamp-2 max-sm:whitespace-normal",
        )}
      >
        {car.make} {car.model}
      </span>
      <span className="mt-0.5 block truncate font-mono text-[10.5px] leading-tight text-muted-foreground">
        {describe(car)}
      </span>
    </span>
  </span>
);

export default CarIdentity;
