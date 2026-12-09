import { cn } from "@/lib/utils";

/* The Twill mark (Direction A3, docs/brand/directions/a-terminal-mark-twill.svg).
   A 4x4 weave: solid cells climb a rising staircase, the rest are carbon-twill
   stripes.

   Optical sizes. One drawing cannot be crisp at every size: the original 64-unit
   artwork put 2-unit stripes on a 14-unit cell, which at 18-22px lands every edge
   on a fraction of a pixel and reads as grain. So the mark is drawn once per
   size, each on an integer grid where every edge falls on a whole pixel when the
   SVG is rendered at that size:

     16 / 24   cells only; the weave cells are a flat tint (no hairlines)
     32 / 48   weave cells carry 2px stripes (2 / 3 of them)
     64        the full artwork

   BrandMark snaps its rendered size to the nearest grid, so a request for 18px
   draws the 16 grid at 16px rather than scaling the 24 grid to a blur. Static
   copies of the artwork (public/brand/*.svg, favicon) are generated from the same
   numbers. */

type Grid = {
  /** viewBox edge and the rendered px size this grid is drawn for. */
  size: number;
  cell: number;
  gap: number;
  margin: number;
  /** Stripe y-offsets inside a weave cell; empty means a flat tint. */
  stripes: number[];
  stripe: number;
};

const GRIDS: Grid[] = [
  { size: 16, cell: 2, gap: 2, margin: 1, stripes: [], stripe: 0 },
  { size: 24, cell: 4, gap: 2, margin: 1, stripes: [], stripe: 0 },
  { size: 32, cell: 6, gap: 2, margin: 1, stripes: [0, 4], stripe: 2 },
  { size: 48, cell: 10, gap: 2, margin: 1, stripes: [0, 4, 8], stripe: 2 },
  { size: 64, cell: 14, gap: 2, margin: 1, stripes: [0, 6, 12], stripe: 2 },
];

/** Flat tint for weave cells on the small grids. Opaque-equivalent of 40% white on black. */
const TINT_OPACITY = 0.4;

/** Staircase of solid cells, as "col,row". */
const SOLID = new Set(["3,0", "2,1", "3,1", "1,2", "2,2", "0,3", "1,3"]);
const CELLS = Array.from({ length: 16 }, (_, i) => ({ col: i % 4, row: Math.floor(i / 4) }));

/** Nearest optical size for a requested pixel size. */
export const gridFor = (px: number): Grid => {
  if (px <= 20) return GRIDS[0];
  if (px <= 28) return GRIDS[1];
  if (px <= 40) return GRIDS[2];
  if (px <= 56) return GRIDS[3];
  return GRIDS[4];
};

type BrandMarkProps = {
  className?: string;
  /** Requested rendered size in px. Snapped to the nearest optical size. Default 24. */
  size?: number;
};

export const BrandMark = ({ className, size = 24 }: BrandMarkProps) => {
  const g = gridFor(size);
  const pitch = g.cell + g.gap;
  return (
    <svg
      aria-hidden="true"
      className={cn("shrink-0", className)}
      width={g.size}
      height={g.size}
      style={{ width: g.size, height: g.size }}
      viewBox={`0 0 ${g.size} ${g.size}`}
      fill="currentColor"
      shapeRendering="crispEdges"
      xmlns="http://www.w3.org/2000/svg"
    >
      {CELLS.map(({ col, row }) => {
        const x = g.margin + col * pitch;
        const y = g.margin + row * pitch;
        const key = `${col}-${row}`;
        if (SOLID.has(`${col},${row}`)) {
          return <rect key={key} x={x} y={y} width={g.cell} height={g.cell} />;
        }
        if (g.stripes.length === 0) {
          return <rect key={key} x={x} y={y} width={g.cell} height={g.cell} fillOpacity={TINT_OPACITY} />;
        }
        return (
          <g key={key}>
            {g.stripes.map((dy) => (
              <rect key={dy} x={x} y={y + dy} width={g.cell} height={g.stripe} />
            ))}
          </g>
        );
      })}
    </svg>
  );
};

/** Text-only version for spaces where the emblem would be redundant.
    Geist Mono 600, tracked to 0.18em: heavy enough to hold its stems at 12px on
    black, and the trailing tracking is pulled back so the mark/wordmark gap and
    right-edge alignment are true. */
export const BrandWordmark = ({ className }: { className?: string }) => (
  <span
    className={cn(
      "-mr-[0.18em] whitespace-nowrap font-mono text-[13px] font-semibold uppercase leading-none tracking-[0.18em] antialiased",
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
  /** Rendered mark size in px. Defaults to the h-[Npx] in markClassName, else 24 (48 stacked). */
  markSize?: number;
  wordmarkClassName?: string;
};

const pxFromClass = (className?: string) => {
  const m = className?.match(/(?:^|\s)h-\[(\d+)px\]/);
  return m ? Number(m[1]) : undefined;
};

/** Mark + Geist Mono wordmark. Horizontal by default; stacked for splash use. */
const BrandLogo = ({
  className,
  layout = "horizontal",
  markClassName,
  markSize,
  wordmarkClassName,
}: BrandLogoProps) => {
  const stacked = layout === "stacked";
  const size = markSize ?? pxFromClass(markClassName) ?? (stacked ? 48 : 24);
  return (
    <span
      className={cn(
        "inline-flex items-center text-foreground",
        stacked ? "flex-col gap-3 text-center" : "gap-2.5",
        className,
      )}
    >
      <BrandMark className={markClassName} size={size} />
      <BrandWordmark className={wordmarkClassName} />
    </span>
  );
};

export default BrandLogo;
