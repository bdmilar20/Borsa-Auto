# Loop: Opus reviews, Sonnet writes, repeat

Goal: Borsa Auto looks and works like a production fintech app, meeting every item in
`docs/plans/ui-overhaul-brief.md`. Each iteration moves it measurably closer. Stop only when the goal
is met or usage runs out; after a usage pause, pick up from the progress log.

Run this as a self-paced `/loop` (invoke the `loop` skill with this file as the prompt). The
orchestrator (you, Opus) never writes feature code itself; it researches, reviews and directs.

## Inspiration bar (Braeden, 2026-12-09)
Before the spec is final, study 20-30+ real sites with an AI-native startup feel that work in finance:
fintech and high-finance startups, trading terminals, data/market-intelligence products, modern
institutions' dashboards (e.g. Ramp, Mercury, Brex, Arc, Rogo, Hebbia, Daloopa, AlphaSense, Koyfin,
TradingView, Robinhood Legend, Public, Composer, Carta, Addepar, Linear, Vercel, Anthropic, Perplexity
Finance, Fiscal.ai, Bloomberg web, Stripe dashboard). Screenshot or describe each, record in the spec
a table of site, what to borrow (dashboard layout, chart, table, footer, onboarding), and link.
Revisit this list during reviews; every major screen should trace to named references.

## Each iteration
1. **Orient (Opus).** Read the progress log at the top of `docs/plans/ui-overhaul.md` and `git log`.
   On the first iteration, do the brief's Phase 1 research and Phase 2 spec first.
2. **Research + review (Opus).** Start the dev server (`preview_start`), screenshot every changed page
   at 1440, 1920, 2560 and 375 wide. Critique against the spec and against the reference products
   (TradingView, Koyfin, Robinhood, Linear, Vercel; Anthropic's frontend-design skill). Search the web
   and look at reference screenshots as deep as needed. Write a ranked list of concrete defects and
   the next slice of work into the progress log.
3. **Write (Sonnet).** Dispatch the slice to subagents with the Agent tool, `model: "sonnet"`,
   `isolation: "worktree"`, one non-overlapping file set each, with precise acceptance criteria and
   the repo rules from `AGENTS.md`. Up to 3 in parallel.
4. **Verify (Opus).** Review each diff and fresh screenshots. Reject or send back anything below the
   bar (generic AI look, broken rules, failing tests). Merge accepted work into the session branch;
   keep `npm run typecheck`, `npm run lint` on touched files and `npx playwright test` green. Commit.
5. **Log + push.** Update the progress log (done, rejected and why, next), push the branch, open or
   update the PR (do not merge). Then schedule the next iteration right away (shortest delay).

## Rules
- Never push to main or merge the PR. No new dependency unless `docs/plans/approved-deps.txt` lists it.
- Never hand-write % changes; monotone palette; green/red only for up/down; no emoji.
- If blocked by a permission denial, log it with the exact fix and work around it.
