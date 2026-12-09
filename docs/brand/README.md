# Borsa Auto logo exploration

Concept boards generated on 2026-09-02 for early identity exploration.

- `logo-concept-01-auction-catalogue.png` — editorial auction-catalogue BA monogram
- `logo-concept-02-market-tape.png` — geometric market-tape BA symbol
- `logo-concept-03-valuation-stamp.png` — framed provenance and valuation emblem

These raster boards were for direction selection, not production logo files. Direction 3 has since
been redrawn as code-native vector assets and tested in the app and landing site.

## Prompt set

All three boards used the built-in ImageGen workflow and the `logo-brand` use case. Shared brief:
create a one-color, vector-friendly responsive identity for “Borsa Auto,” a Bloomberg-style
collector-car market-intelligence product. Each board shows a primary horizontal lockup,
standalone symbol, stacked lockup, square app/favicon treatment, tiny-size test, and reversed
black-on-white test. The concepts avoid literal cars, gauges, flags, crests, gavels, coins,
stock arrows, gradients, shadows, 3D, and watermarks.

Direction-specific prompts:

1. **Auction Catalogue:** an editorial BA monogram informed by auction typography, lot numbers,
   registration marks, and precise catalogue rules; paired with a restrained high-contrast serif.
2. **Market Tape:** a geometric BA symbol built from a few horizontal data-tape bars and one
   circular negative-space cut; paired with a clean Swiss-style grotesk sans serif.
3. **Valuation Stamp:** an open rectangular frame, one diagonal, and restrained BA structure,
   suggesting provenance, a chassis plate, an auction lot frame, and a plotted range; paired with
   an editorial display serif.

## Implemented direction

Direction 3 is implemented as an open-frame BA mark plus the site's existing Instrument Serif
lettering. `src/components/brand/BrandLogo.tsx` exports the standalone `BrandMark`, the text-only
`BrandWordmark`, and a default lockup with horizontal and stacked layouts. The app header and the
landing header/footer use the same component. `public/brand/mark-light.svg` and
`public/brand/mark-dark.svg` are standalone transparent SVG marks for dark and light surfaces.
`public/favicon.svg` and its legacy `favicon.ico` fallback use the same mark on a dark square.
Both HTML entry points declare the SVG favicon.

The mark and lockups are original code-native redraws inspired by the chosen concept board, not
traced raster output. If changing the mark's geometry, update the React component and the three
SVG/ICO assets together. The concept boards remain exploration references, not shippable logos.

## 2026-12 directions (`directions/`)

Three candidate replacements for the valuation stamp, each with a mark SVG, a lockup SVG
(live text, outline before shipping), a static preview page and a 2x PNG of it. All keep the
monotone palette; green/red appear only on change values. Figures in the previews are illustrative.

- **A — Terminal** (`a-terminal.*`): key-cap mark with a stepped price line; Geist + Geist Mono.
- **B — Catalogue** (`b-catalogue.*`): estimate bracket with a hammer dot, reused as the result
  chart; Newsreader + Inter Tight.
- **C — Plate** (`c-plate.*`): registration-plate BA; Archivo Expanded + JetBrains Mono; light
  marketing site, dark app.

Later rounds on Terminal: `a-terminal-marks.*` (flap, matrix, twill) and `a-terminal-round3.*` (step, twill, notch, hallmark, hub). See `research.md`.

PNGs are regenerated with Playwright at 1440px wide, deviceScaleFactor 2, full page.
