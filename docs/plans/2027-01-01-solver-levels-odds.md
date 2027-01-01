# Plan: solver, levels and honest odds

Spec: [solver, levels and honest odds](../specs/2027-01-01-solver-levels-odds.md). Each task starts with a failing test.

1. **Solver** (`src/solver/solve.ts`). Deal or any position to yes (with moves), no or unknown, in portions. Tested against a plain
   search that uses only the rules; every yes is replayed through the rules.
2. **Simple player** (`src/solver/player.ts`). Sensible moves with weights. Gives the ease of a deal, and the hint for a table.
3. **Deal list** (`tools/rate-deals.ts`, `src/app/deals.ts`). Solve, rate, cut into thirds, mix in unwinnable deals, write the list.
   Draw 1 and draw 3 use different deal numbers. Tests for sizes, shares, no number twice, samples solved again.
4. **Points and record.** Level on each win, old wins rated later, deals played before, solvable deals in a count of their own.
5. **Game flow.** Level and switch in the settings and the save; giving up, truth, try again; hint. Old saves still load.
6. **Table and menu.** Header, menu, truth, hint light, five languages.
7. **Browser test**, screenshots on a desktop and a phone, README, pull request.

Choices made here: the kind of deal (winnable or not) is drawn first, with exactly the odds shown, then a deal of that kind that
hasn't been played. So the odds hold for every single deal, whatever was played before. Once a level has run out of either kind,
all its deals are without points, so that this gives nothing away.
