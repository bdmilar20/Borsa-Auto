import { cn } from "@/lib/utils";

/* The Twill mark (Direction A3, docs/brand/directions/a-terminal-mark-twill.svg).
   A 4x4 weave: solid cells climb a rising staircase, the rest are three-thread
   stripes, like carbon twill. Geometry is on a 64 grid — 14px cells, 2px gaps. */
const CELL = 14;
const STEP = 16;
const SOLID = new Set(["3,0", "2,1", "3,1", "1,2", "2,2", "0,3", "1,3"]);
const CELLS = Array.from({ length: 16 }, (_, i) => ({ col: i % 4, row: Math.floor(i / 4) }));

type BrandMarkProps = {
  className?: string;
  /** "small" flattens the stripes to a mid-grey so the mark stays crisp at 16–20px. */
  variant?: "full" | "small";
};

export const BrandMark = ({ className, variant = "full" }: BrandMarkProps) => (
  <svg
    aria-hidden="true"
    className={cn("shrink-0", className)}
    viewBox="0 0 64 64"
    fill="currentColor"
    xmlns="http://www.w3.org/2000/svg"
  >
    {CELLS.map(({ col, row }) => {
      const x = 1 + col * STEP;
      const y = 1 + row * STEP;
      if (SOLID.has(`${col},${row}`)) {
        return <rect key={`${col}-${row}`} x={x} y={y} width={CELL} height={CELL} />;
      }
      if (variant === "small") {
        return <rect key={`${col}-${row}`} x={x} y={y} width={CELL} height={CELL} opacity={0.4} />;
      }
      return (
        <g key={`${col}-${row}`}>
          <rect x={x} y={y} width={CELL} height={2} />
          <rect x={x} y={y + 5} width={CELL} height={2} />
          <rect x={x} y={y + 10} width={CELL} height={2} />
        </g>
      );
    })}
  </svg>
);

/** Text-only version for spaces where the emblem would be redundant. */
export const BrandWordmark = ({ className }: { className?: string }) => (
  <span
    className={cn(
      "font-mono text-[13px] font-medium uppercase leading-none tracking-[0.2em] whitespace-nowrap",
      className,
    )}
  >
    Borsa Auto
  </span>
);

type BrandLogoProps = {
  className?: string;
  layout?: "horizontal" | "stacked";
  markClassName?: string;
  markVariant?: BrandMarkProps["variant"];
  wordmarkClassName?: string;
};

/** Mark + Geist Mono wordmark. Horizontal by default; stacked for splash use. */
const BrandLogo = ({
  className,
  layout = "horizontal",
  markClassName,
  markVariant,
  wordmarkClassName,
}: BrandLogoProps) => (
  <span
    className={cn(
      "inline-flex items-center text-foreground",
      layout === "stacked" ? "flex-col gap-3 text-center" : "gap-3",
      className,
    )}
  >
    <BrandMark
      className={cn(layout === "stacked" ? "h-12 w-12" : "h-[22px] w-[22px]", markClassName)}
      variant={markVariant}
    />
    <BrandWordmark className={wordmarkClassName} />
  </span>
);

export default BrandLogo;
