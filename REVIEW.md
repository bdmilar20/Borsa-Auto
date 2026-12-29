# Review instructions

## Important means
A wrong, invented or missing figure shown as real; a user's saved choices lost or overwritten; a test that cannot fail. Style is a nit (at most three). Skip what lint and typecheck enforce.

## Always check
- A failed, pending or partial query is shown as unavailable, never `[]`, 0 or an all-clear (a failed alerts read once said no ingest job was overdue). Check `src/lib/*Queries.ts` and every caller.
- A failed background refresh still uses cached data; no form or "Skip" button saves empty defaults over saved preferences (`src/pages/Onboarding.tsx`).
- A null or missing index level never becomes 0 (`Number(null)`); use `src/lib/indexLevels.ts`.
- Every surface that quotes a model's price change, including screen-reader summaries, tables and watchlists, withholds it on fewer than 5 sales at either end (`isChangeMeasurable`, `MIN_ENDPOINT_SALES`). Portfolio gain against cost and published index changes have their own rules.
- Percentage changes come from `src/lib/marketMetrics.ts`.
- Variant-only and dormant models still get a page with no invented model-level price.
- Ingest validates each BaT item and counts rows the table kept, not rows sent.
- Paired SQL and TypeScript definitions change together (`docs/PROJECT.md`, Operational gotchas).
- Chart drag and resize: nothing scrolls before the pointer moves, at both viewport edges.

## Tests
- Restore the old behaviour and the new test must fail on every run. Assert the settled query cache or final screen, not the first state observed.
- A mock of the hook under test proves nothing about that hook; use the Supabase fake.
