# Brand

The shipped identity ("Terminal", chosen December 2026): true-black ground, square corners,
Geist for UI and headlines, Geist Mono for figures, labels and the wordmark. Colour rules
are in [ADR 0008](../adr/0008-monotone-palette.md).

## Mark

A 4 × 4 woven grid ("Twill"), a nod to exposed carbon weave and to a terminal key cap.

- `src/components/brand/BrandLogo.tsx` draws it from geometry and exports `BrandMark`,
  `BrandWordmark` and the lockup. One drawing is not crisp at every size, so the mark is
  drawn on separate integer grids for 16, 24, 32, 48 and 64 px and snaps to the nearest;
  below 32 px the weave stripes are dropped.
- `public/brand/mark-dark.svg`, `public/brand/mark-light.svg`: standalone marks for dark and
  light grounds.
- `public/favicon.svg` and `public/favicon.ico`: the 16 px drawing on a black square.

Change the geometry in `BrandLogo.tsx` and regenerate the SVG and ICO assets together.

## Rules

- Monotone only; the mark must work in one colour on black and on white.
- It must hold at 16 px on its own.
- The wordmark is live text, uppercased in CSS, so the DOM text stays "Borsa Auto".
