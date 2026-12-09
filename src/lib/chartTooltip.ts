/**
 * Minimal shape of the props Recharts hands to a custom `<Tooltip content>`
 * component. Recharts' own exported types are generic over the chart's data
 * shape and awkward to satisfy from a plain function component, so the pages
 * previously typed these as `any`. This covers the fields we actually read.
 */
export type ChartTooltipPayloadItem = {
  dataKey?: string | number;
  name?: string | number;
  value?: number;
  color?: string;
  /** Dash pattern of the series' stroke, so the swatch matches the line. */
  dash?: string;
};

export type ChartTooltipProps = {
  active?: boolean;
  payload?: ChartTooltipPayloadItem[];
  label?: string | number;
};
