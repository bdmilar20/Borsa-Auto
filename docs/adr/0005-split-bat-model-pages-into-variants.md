# 0005. Split BaT model pages into models and variants

- Status: Accepted
- Date: 2026-12-09
- Governed code: `scripts/ingest/bat.ts`, `src/lib/marketModel.ts`, `src/pages/CarDetail.tsx`

## Context

BaT's model pages are coarse. `lamborghini/aventador` held base cars, the SV, SVJ and
Ultimae (1.5–2× the price) and two different cars built on its parts, the Countach
LPI 800-4 and the Sián, both over $2M. One Countach sale was the Aventador's monthly median;
the base Aventador read $987k instead of $387k, and no variant could be searched for.

## Decision

- `model_slug_rules` maps a title regex, per BaT page, to its own model. 534 rules,
  drafted per make group and reviewed against titles and prices.
- A variant gets its own model when it has **3+ sales and a median 25%+ away from the
  rest** of its page. A misfiled different car moves regardless.
- Each sale stores the result in `auctions.model_slug / model_name / model_make`, kept
  current by trigger on ingest; `apply_model_slug_rules(from_id, to_id)` recomputes after
  a rule change.
- **Every app read keys on `model_slug`, not `bat_model_slug`.** `model_price_stats.parent_slug`
  links a variant back to its BaT page for the family view and breadcrumb.

## Consequences

**Governed code:** `src/components/car/VariantIndex.tsx`.

- Prices describe one car each. The headline index fell from 97.14 to 91.75 when this
  shipped, because mix shift that had been read as appreciation was removed.
- The rules are data and need maintenance as BaT adds models.
- A model needs at least one sold sale to get a page.

## Alternatives considered

- Parsing variants from titles at query time: too slow on 270k rows, and untestable.
- A full generation/chassis taxonomy: more correct, much more work; the variant bar
  captures the cases that move prices.
