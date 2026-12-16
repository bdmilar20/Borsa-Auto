
const STROKES = [
  "hsl(0 0% 96%)",
  "hsl(0 0% 55%)",
  "hsl(0 0% 78%)",
  "hsl(0 0% 40%)",
  "hsl(0 0% 88%)",
  "hsl(0 0% 65%)",
];

const DASHES: (string | undefined)[] = [
  undefined,
  undefined,
  "6 4",
  "2 3",
  "10 4",
  "1 3",
];

export interface SeriesStyle {
  stroke: string;
  strokeDasharray?: string;
}

export const seriesStyle = (index: number): SeriesStyle => ({
  stroke: STROKES[index % STROKES.length],
  strokeDasharray: DASHES[index % DASHES.length],
});

export const seriesSwatch = (index: number): React.CSSProperties => {
  const { stroke, strokeDasharray } = seriesStyle(index);
  return strokeDasharray
    ? {
        backgroundImage: `repeating-linear-gradient(to right, ${stroke} 0 4px, transparent 4px 7px)`,
      }
    : { backgroundColor: stroke };
};
