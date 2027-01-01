# Liberty Solitaire

A solitaire game that doesn't ask you to pay for it. No ads, no account, no subscription, no telemetry: a piece of art, and
nothing but solitaire.

**[Play it in your browser](https://symphonic-navigator.github.io/liberty-solitaire/)**

Instead of ordinary playing cards there are four houses in Art Deco style: **Sun** and **Comet** in red, **Moon** and **Star**
in black. On each card a skyscraper grows with its value, and Pilot, Navigator and Architect take the place of jack, queen and
king. Win, and the four towers lift off.

## State

First playable version: Klondike with draw 1 or draw 3, unlimited undo, auto-resolve, a score across all games, and five
languages (German, English, French, Spanish, Italian). Three songs, lift doors, hints, and a detector that says so when a game
can't be won any more. Still to come: controller support, desktop builds. See the [specs](docs/specs).

## Honest odds

Some deals of Klondike can't be won. Most games keep quiet about it. This one tells you how many, and after you give up, it
says whether yours could have been won.

| Level | Can't be won | Draw 1 | Draw 3 |
|---|---|---|---|
| Easy | 1 in 20 | 1,000 points | 2,000 |
| Medium | 1 in 10 | 1,500 | 3,000 |
| Hard | 1 in 5 | 2,500 | 5,000 |

The game ships with a [list of 18,000 deals](src/app/deals/klondike.json). A solver has found a win for each winnable deal, or
proved that there is none. The level comes from a simulated player who sees only what you see and plays each winnable deal 400
times: the more often it gets stuck, the harder the deal. "Solvable deals only" leaves the unwinnable ones out, without points.

`pnpm rate` makes the list anew, with the same result every time. It takes about half an hour on four cores.

## Controls

| Input | Does |
|---|---|
| Drag | moves a card or a run |
| Double click, double tap | sends a card to its foundation |
| Click on the stock, Space | draws |
| Ctrl+Z / Ctrl+Shift+Z | undo / redo |
| F | finishes the game, when no decision is left |
| H | hint: the best move by the cards you can see |
| N | new game |
| M | music off and on |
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
| `src/solver` | finds out whether a deal can be won and whether a game is lost; the simulated player, who also gives the hints |
| `src/art/art-deco` | the cards, drawn by code |
| `src/app` | table, motion, score, languages, the list of deals |
| `tools` | makes the list of deals |

Another language is one more file in `src/app/languages`.

Every push to `master` runs the checks, and when they pass, [the same workflow](.github/workflows/ci.yml) puts that build on
GitHub Pages. It needs *Settings → Pages → Source: GitHub Actions*, once per repository.

## License

[MPL 2.0](LICENSE) for everything **except the music**: the songs in [src/app/music](src/app/music), made with ElevenLabs, are not for reuse, see the
[notice](src/app/music/NOTICE.md). The fonts Limelight and Josefin Sans are under the SIL Open Font License; the texts are in
[public/licenses](public/licenses) and ship with the game.
