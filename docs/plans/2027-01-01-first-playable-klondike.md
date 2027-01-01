# Plan: first playable Klondike

Spec: [first playable Klondike](../specs/2027-01-01-first-playable-klondike.md). Each task starts with a failing test.

1. **Scaffold.** Vite, React, Tailwind, Vitest, lint, CI. Test for the import rules between folders.
2. **Engine.** `random` (seeded shuffle, pinned), `table` (steps and their inverse), `session` (play, undo, redo).
3. **Klondike.** Deal, `steps` for a move or null, draw and recycle, home move, win, auto-resolve. Random-play test.
4. **Save.** Moves only; loading replays them through the rules; anything odd is rejected.
5. **Record.** List of wins, score derived from it, statistics, settings, storage that may be missing.
6. **Art.** Port of `Card.dc.html`, compared with the sample sheet by eye; tests for floors, colours and names.
7. **Layout.** Pure function: window + table to card positions; longest column always fits.
8. **Store.** Game flow without a DOM: deal, move, undo, finish, win.
9. **Table.** React view, drag, double click, keys, motion, menu, five languages.
10. **Browser test.** A recorded game played to the win with a real mouse. Then the first artifact.
11. **Launch.** Canvas show for the win, reduced motion, polish. Artifact replaced in place. README, pull request.
