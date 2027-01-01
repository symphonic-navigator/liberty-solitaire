# Plan: comfort, statistics and deal numbers

Spec: [2027-01-01-comfort-statistics-deals.md](../specs/2027-01-01-comfort-statistics-deals.md). Built on the branch of FreeCell and
Spider, in three commits on one branch, each playable. A failing test comes before the code of each step.

1. **Comfort.** Shared settings: `oneClick`, `speed`, `leftHanded`, `contrast`, `counters`. A board gets a second table of places for
   the upper row; `handed()` picks one. `motion.ts` holds the speed. `tell.ts` turns a change of state into words, as `cues.ts` turns
   it into sounds. The menu leaves `App.tsx` and gets pages. Klondike gets its five lessons.
2. **Statistics.** A record gets one line for each finished game. `played` and `won` stay as they were and now mean "from before there
   were lines", so that old records need no change and no guess. A reset stores a date. `statistics.ts` works everything out.
   The clock counts in steps and ignores long gaps, so a computer that slept adds nothing.
3. **Deal numbers and progress.** `codes.ts` reads and writes codes. A chosen deal is a game played "again" with a word of its own.
   Its level is measured in a worker, because Spider needs up to three seconds: the page stays quick, and the level appears when it
   is known. `progress.ts` packs, checks and merges; merging twice must equal merging once.

The solvers, the rules, the engine and the lists of deals stay untouched.
