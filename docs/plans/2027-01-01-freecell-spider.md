# Plan: FreeCell and Spider

Specs: [FreeCell](../specs/2027-01-01-freecell.md), [Spider](../specs/2027-01-01-spider.md).

1. **Spider's risk first.** A throwaway solver on 200 random deals for each number of houses. Result: 200 of 200 with one house, 198 of
   200 with two, well under a second each. Both get built.
2. **One description per game** (`src/app/games`). App, table, cursor, layout, saves and score stop mentioning Klondike. Klondike plays as
   before, its tests stay, old saves and scores still load. `src/engine` is unchanged.
3. **FreeCell.** Rules, solver, simulated player, list of 9,000 deals, description, tutorial. The solver is compared with a plain search
   that uses only the rules; each win is replayed through the rules.
4. **Spider.** The same, with 6,000 deals, and the launch with eight towers.
5. **Browser tests** that run for each new game: whole games by mouse and keyboard, tutorial, hint, undo, reload, giving up, reduced
   motion. Screenshots on a desktop and a phone. README, pull request.

Choices made here:

- **FreeCell hints think to the end.** All cards lie open, so searching for the win uses nothing that the player can't see.
- **Spider's "lost"** uses an exhaustive search for a way to turn over another card, and only once the stock is empty.
- **Spider's simulated player** tries several ways side by side with two houses (8) and one with a single house. A player who never takes
  a move back hardly ever wins with two houses, so nothing would tell those deals apart.
