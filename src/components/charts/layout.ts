export const Y_AXIS_WIDTH = 58;
export const X_AXIS_HEIGHT = 26;
export const CHART_MARGIN = { top: 10, right: 4, bottom: 0, left: 6 };

/** Slimmer axes for small embedded charts. */
export const COMPACT_Y_AXIS_WIDTH = 44;
export const COMPACT_X_AXIS_HEIGHT = 20;

export interface ChartLayout {
  yAxisWidth: number;
  xAxisHeight: number;
  fontSize: number;
}

export const layoutFor = (compact: boolean): ChartLayout =>
  compact
    ? { yAxisWidth: COMPACT_Y_AXIS_WIDTH, xAxisHeight: COMPACT_X_AXIS_HEIGHT, fontSize: 10 }
    : { yAxisWidth: Y_AXIS_WIDTH, xAxisHeight: X_AXIS_HEIGHT, fontSize: 11 };

/** Share of the plot height the volume bars may use. */
export const VOLUME_SHARE = 0.18;
