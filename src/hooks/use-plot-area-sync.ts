import { useLayoutEffect } from "react";
import { usePlotArea } from "recharts";
import type { PlotRect } from "@/components/charts/ChartBody";

export function usePlotAreaSync(onPlot: (rect: PlotRect) => void) {
  const area = usePlotArea();
  const x = area?.x;
  const y = area?.y;
  const width = area?.width;
  const height = area?.height;
  useLayoutEffect(() => {
    if (x == null || y == null || width == null || height == null) return;
    onPlot({ x, y, width, height });
  }, [x, y, width, height, onPlot]);
}
