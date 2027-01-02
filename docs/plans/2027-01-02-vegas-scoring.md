# Plan: Vegas scoring

Spec: [Vegas scoring](../specs/2027-01-02-vegas-scoring.md).

1. **Money and passes** (`src/rules/klondike/vegas.ts`): what a game costs and pays, and how many passes the moves so far have used. Pure
   sums. `src/engine` and the rules of Klondike don't change.
2. **The search** (`src/solver/earn.ts`): can any sequence of moves bring one more card home within the passes that are left? It serves the
   dead-end message and the hints. Compared with a plain search that uses only the rules.
3. **Klondike with limited passes** (`src/app/games/vegas.ts`): the description of Klondike, with every part that assumes endless passes
   replaced: moves, draw, hint, "Finish", search. The game asks for it by the number of turnovers left, so Undo and reload need nothing.
4. **On top of the round of comfort, statistics and deal numbers:** saved game, record lines, menu, header, cash-out, statistics, codes,
   five languages.
5. **Browser tests** for mouse, touch, keyboard and controller, on a desktop and a phone size. README, pull request, preview.
