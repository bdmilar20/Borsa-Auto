import MakeMark from "@/components/shared/MakeMark";
import { describe } from "@/lib/carContext";
import type { MarketModel } from "@/lib/marketModel";
import { cn } from "@/lib/utils";

const CarIdentity = ({
  car,
  className,
  markSize = "sm",
  wrapName = false,
}: {
  car: Pick<MarketModel, "make" | "model" | "yearStart" | "yearEnd">;
  className?: string;
  markSize?: "sm" | "md";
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
