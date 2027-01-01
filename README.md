# Liberty Solitaire

A solitaire game that doesn't ask you to pay for it. No ads, no account, no subscription, no telemetry: a piece of art, and
nothing but solitaire.

Instead of ordinary playing cards there are four houses in Art Deco style: **Sun** and **Comet** in red, **Moon** and **Star**
in black. On each card a skyscraper grows with its value, and Pilot, Navigator and Architect take the place of jack, queen and
king. Win, and the four towers lift off.

## State

First playable version: Klondike with draw 1 or draw 3, unlimited undo, auto-resolve, a score across all games, and five
languages (German, English, French, Spanish, Italian). Still to come: music, a solver with honest odds and difficulty levels,
controller support, desktop builds. See the [spec](docs/specs/2027-01-01-first-playable-klondike.md).

## Controls

| Input | Does |
|---|---|
| Drag | moves a card or a run |
| Double click, double tap | sends a card to its foundation |
| Click on the stock, Space | draws |
| Ctrl+Z / Ctrl+Shift+Z | undo / redo |
| F | finishes the game, when no decision is left |
| N | new game |
| Esc | puts a held card back |

## Development

Needs Node 22 and pnpm.

```sh
pnpm install
pnpm dev          # play while you change things
pnpm check        # lint, tests, type check, build
pnpm exec playwright install chromium   # once
pnpm e2e          # plays the built game in a browser
```

| Folder | Job |
|---|---|
| `src/engine` | piles, moves, undo, seeded shuffle; knows no particular game |
| `src/rules/klondike` | the rules of Klondike and auto-resolve |
| `src/art/art-deco` | the cards, drawn by code |
| `src/app` | table, motion, score, languages |

Another language is one more file in `src/app/languages`.

## License

[MPL 2.0](LICENSE). The fonts Limelight and Josefin Sans are under the SIL Open Font License; the texts are in
[public/licenses](public/licenses) and ship with the game.
