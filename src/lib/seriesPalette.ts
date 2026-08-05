/**
 * Colours for charts that plot several series at once.
 *
 * Green and red are spoken for: in this system they mean appreciation and
 * depreciation and nothing else. A multi-series chart that used them for
 * identity — as the brand and garage charts did — makes a red line mean "this
 * is the Honda" on one screen and "this lost value" on the next.
 *
 * So identity is carried by luminance and dash pattern instead, both of which
 * survive the monotone palette. The ramp alternates bright/dim rather than
 * stepping down evenly, so the first two series (the common case) are as far
 * apart as the scale allows.
 */

const STROKES = [
  "hsl(0 0% 96%)",
  "hsl(0 0% 55%)",
  "hsl(0 0% 78%)",
  "hsl(0 0% 40%)",
  "hsl(0 0% 88%)",
  "hsl(0 0% 65%)",
];

// Dashes start at the third series: with two lines, luminance alone is
// unambiguous and solid strokes read cleaner.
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

/** Legend swatch matching `seriesStyle` — a dashed line, not a filled dot. */
export const seriesSwatch = (index: number): React.CSSProperties => {
  const { stroke, strokeDasharray } = seriesStyle(index);
  return strokeDasharray
    ? {
        // Recreate the dash rhythm with a repeating gradient so the swatch and
        // the line it labels are visibly the same thing.
        backgroundImage: `repeating-linear-gradient(to right, ${stroke} 0 4px, transparent 4px 7px)`,
      }
    : { backgroundColor: stroke };
};
