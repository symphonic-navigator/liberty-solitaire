# Plan: daily challenges

Spec: [Daily challenges](../specs/2027-01-02-daily-challenges.md).

1. **Goals** (`src/app/challenges/goals.ts`). `win`, `moves` with a limit, `part` with a number. Each game answers `part(table, n)`: how
   much of it is done. Tests: each goal one move before it is reached, and when it is reached.
2. **Wins of the simulated player as moves** (`winsOf` beside each `easeOf`). Levels stay as they are, which the old tests prove.
3. **The list** (`tools/make-challenges.ts`, `pnpm challenges klondike`). Entry i takes the first fitting deal from number
   10,000,001 + 1,000 i on, so the order of work can't change the result. Every goal is replayed through the rules before it is written.
4. **Days** (`days.ts`). A day is its date as text, entry 0 is 2027-01-01. Tests: around midnight, when the clocks change, leap years, first
   day, day to come, after the last entry.
5. **Playing.** The game holds at most one challenge beside the running games. Own key in the browser: marks, and the challenge in
   progress. Tests: nothing else changes; reload; over the limit and back with Undo; done once.
6. **Calendar page, sharing a day, header, sign after a part**, texts in five languages, in the menu and with the links of the comfort round.
7. **Browser tests** by mouse, keyboard and controller, screenshots on a desktop and a phone. README, pull request, preview.

Choices made here:

- **A limit** lies between the shortest win known and the median win of the simulated player, a third of the way up. The shortest win is the best
  one of that player or the solver, with every move left out that isn't needed. So the limit is proved, and most of those wins miss it.
- Hard deals with draw 3 get no limits: the simulated player wins them too rarely to measure anything.

What could go wrong, each with a test:

- The clock is set back or ahead: marks stay, and days to come stay closed.
- A saved challenge or mark is damaged: the game starts normally without it.
- Undo back over the moment in which a goal was reached: the mark stays, and the sign doesn't come twice.
- Finishing by itself goes past a part or a limit: both count as they do by hand.
- A challenge is open in two windows: marks of both stay.
