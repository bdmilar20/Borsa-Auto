import { cn } from "@/lib/utils";


type Grid = {
  size: number;
  cell: number;
  gap: number;
  margin: number;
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

const TINT_OPACITY = 0.4;

const SOLID = new Set(["3,0", "2,1", "3,1", "1,2", "2,2", "0,3", "1,3"]);
const CELLS = Array.from({ length: 16 }, (_, i) => ({ col: i % 4, row: Math.floor(i / 4) }));

const gridFor = (px: number): Grid => {
  if (px <= 20) return GRIDS[0];
  if (px <= 28) return GRIDS[1];
  if (px <= 40) return GRIDS[2];
  if (px <= 56) return GRIDS[3];
  return GRIDS[4];
};

type BrandMarkProps = {
  className?: string;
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
  markSize?: number;
  wordmarkClassName?: string;
};

const pxFromClass = (className?: string) => {
  const m = className?.match(/(?:^|\s)h-\[(\d+)px\]/);
  return m ? Number(m[1]) : undefined;
};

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
