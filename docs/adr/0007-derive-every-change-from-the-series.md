# 0007. Derive every percentage change from the plotted series

- Status: Accepted
- Date: 2026-08-05
- Governed code: `src/lib/marketMetrics.ts`

## Context

Early screens stored change values (`change3mo`, `change1yr`) as literals beside the price
history they described. They disagreed with the chart drawn next to them: a card read
"+8.1%" while its range bar sat at the 12-month low. Panels also chose their own time
windows, so two numbers on one screen could describe different periods.

## Decision

- Every percentage change in the app comes from a price series through
  `src/lib/marketMetrics.ts` (`changeOver`, `changeBetween`, `windowOf`).
  `windowOf(n)` returns **n + 1** points on purpose: three months of change needs four
  monthly observations.
- Panels take a `RangeKey` prop from one shared selector instead of choosing a window.
- Multi-series charts default to rebased percentages on a shared axis so price levels
  far apart do not obscure the trends. BrandPage also offers a dollar view for comparing
  absolute prices. It charts up to six models by 12-month sales so luminance and dash
  can still distinguish the lines. The window controls the chart, row trends and change
  ranking. Sales counts and the selection of most-traded models stay on 12 months.

## Consequences

- A number and the chart beside it cannot disagree.
- Adding a metric means adding it to `marketMetrics.ts`, not computing it in a component.
