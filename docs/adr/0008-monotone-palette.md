# 0008. Monotone palette; green and red mean only up and down

- Status: Accepted
- Date: 2026-08-04
- Governed code: `src/lib/seriesPalette.ts`

## Context

In a market product, colour is read as signal. The first design used an amber accent and
coloured series lines; a red line meant "the Honda" on one screen and "a loss" on the next,
and green was used for success states and status dots.

## Decision

- Every grey is a pure neutral (hue 0). `--highlight`, a light neutral, carries emphasis.
- Green (`text-up`) and red (`text-down`) are reserved for appreciation
  and depreciation. Never status, success, selection, sentiment or series identity.
- OAuth provider marks retain their official appearance for recognition. The Google
  mark in `ProviderIcon` uses brand colours and GitHub uses the current text colour.
- Charts with several series get identity from luminance and dash pattern
  (`src/lib/seriesPalette.ts`).
- No emoji in the UI.

## Consequences

- In market data, colour signals a price move, so moves are found at a glance.
- Status needs another channel (text, weight, icon), which is a deliberate constraint.
