# Liberty Solitaire

A solitaire game that doesn't ask you to pay for it. No ads, no account, no subscription, no telemetry: a piece of art, and
nothing but solitaire.

**[Play it in your browser](https://symphonic-navigator.github.io/liberty-solitaire/)**

Instead of ordinary playing cards there are four houses in Art Deco style: **Sun** and **Comet** in red, **Moon** and **Star**
in black. On each card a skyscraper grows with its value, and Pilot, Navigator and Architect take the place of jack, queen and
king. Win, and the four towers lift off.

## State

Five games and a calendar of daily challenges: **Klondike** with draw 1 or draw 3, for points or by Vegas rules, **FreeCell**, **Spider** with one or two houses, **Pyramid**
and **TriPeaks**. Each has a short tutorial, which all but Klondike offer at the first visit. Unlimited undo, auto-resolve, one score across all games, and five languages (German, English, French,
Spanish, Italian). Each game waits where you left it while you play another. Six songs, sounds made by code, lift doors, hints, and a detector that says so when a game
can't be won any more. Playable by mouse, touch, keyboard or controller. Still to come: desktop builds. See the [specs](docs/specs).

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

**Pyramid** works the same way, with the same odds and the points of draw 1, and a [list of 9,000 deals](src/app/deals/pyramid.json).
Its stock can be gone through three times.

In FreeCell, Spider and TriPeaks every deal we hand out can be won, and a solver has found the win. That leaves out very little: FreeCell
deals without a win are extremely rare, and in TriPeaks it is about 1 in 33. In Spider the solver knows the hidden cards, you don't, and deals it couldn't crack are
missing from the list.

| Level | FreeCell, TriPeaks | Spider, one house | Spider, two houses |
|---|---|---|---|
| Easy | 1,000 points | 1,000 | 2,000 |
| Medium | 1,500 | 1,500 | 3,000 |
| Hard | 2,500 | 2,500 | 5,000 |

There are 9,000 deals each for FreeCell and TriPeaks and 6,000 for Spider. Their levels come from simulated players too; each level is a third of all
deals measured.

`pnpm rate` makes Klondike's list anew, `pnpm rate:more` with `freecell`, `spider`, `pyramid` or `tripeaks` the others, with the same
result every time. Klondike takes about half an hour on four cores. `pnpm challenges klondike` makes the list of its daily
challenges, and likewise for the others. A list that has been published is only ever added to at its end, or a day would no longer be the
same for everybody.

## Vegas

Klondike can also be played for money that doesn't exist. A game costs $52, every card you bring home pays $5, and the stock can be gone through
once with draw 1, three times with draw 3. So a game you can't win can still be a good one. A simple simulated player loses about $3 to $5 a game
on average; you should do better.

The balance runs on from game to game and may go below zero. It buys nothing, and it has nothing to do with your score. The cards come from a
really shuffled deck, without levels. Undo is free here too, and gives back money and passes. Hints, "Finish" and the message that there is
nothing more to earn all keep to the passes you have left.

## Your way to play

In the menu under *Comfort*: move cards by one click instead of dragging, play faster or without motion, mirror the table for the left
hand, switch on high contrast, and show time and moves. High contrast and reduced motion also follow what your system asks for.

After each move the game puts into words what happened, and T reads the whole table. That is meant for screen readers, but nobody has
tried it with a real one yet. If you do, please tell us how it went.

## Challenges

Every day has one challenge per game, and the calendar in the menu holds them all, from 1 January 2027 on. Some ask for a win, some for a win
in few moves, some only for part of the way, such as all four fives at home. A solver has met each of them, so each can be met.

Days don't run out. Play today's, last month's, or none at all: no streak breaks, and nothing reminds you. A challenge done gets a mark in
the calendar, no points. Everybody has the same ones, so a day can be passed on as a link, such as
[#2027-01-02](https://symphonic-navigator.github.io/liberty-solitaire/#2027-01-02).

## Statistics

For each game, mode and level: played, won, best time, fewest moves, and the longest row of wins. Deals that could not be won are counted
apart and don't spoil your win rate. There are no reminders and no streaks to lose. Nothing leaves your device.

## Deal numbers

Every deal has a code, which you can type in, or pass on as a link:

| Code | Means |
|---|---|
| `K1-20417`, `K3-20417` | Klondike, draw 1 or draw 3 |
| `V1-20417`, `V3-20417` | Klondike by Vegas rules, with the same cards as `K1` and `K3` |
| `F-20417` | FreeCell |
| `S1-20417`, `S2-20417` | Spider, one or two houses |
| `P-20417` | Pyramid |
| `T-20417` | TriPeaks |

[#K3-20417](https://symphonic-navigator.github.io/liberty-solitaire/#K3-20417) opens that deal. The number goes from 1 to 4,294,967,295 and
always means the same cards. A deal that you choose brings no points and no Vegas money, and nobody has checked whether it can be won.

## Keep your progress

Score, statistics and running games live in your browser, and a browser can lose them. *Keep my progress* in the menu saves them as a file
or text. Loading it, here or on another device, adds what is missing and never deletes anything.

## Sound

Every sound is computed by the [synthesizer in the game](src/app/sound/synth.ts), no recordings. A card that goes to its foundation plays
a note, higher with each floor of its tower; in TriPeaks the notes climb with every card of a run. The notes follow the key of the song that is playing. Music and sounds have
separate volumes in the menu; 0 is off.

## Controls

| Does | Mouse, touch | Keyboard | Controller (Xbox names) |
|---|---|---|---|
| move a card or a run | drag | arrow keys, Enter | D-pad or left stick, A |
| send a card to its foundation; in Spider, a card or run to the best column | double click, double tap | Enter twice | A twice |
| Pyramid: take a pair | click both, or drag one onto the other | Enter, arrows to the partner, Enter | A, D-pad, A |
| TriPeaks: take a card; Pyramid: an Architect | click | Enter | A |
| put a held card back | | Esc | B |
| draw; in Spider, deal a row | click on the stock | Space | X |
| hint: the best move by the cards you can see; when a game only looks stuck, the way on | button | H | Y |
| undo / redo | buttons; right click is undo | Ctrl+Z / Ctrl+Shift+Z | LB / RB |
| finish the game, when no decision is left | button | F | hold View |
| menu | button | Esc | Menu |
| new game, music | buttons | N, M | in the menu |
| read the table aloud, with a screen reader | | T | |

The cursor stops only at cards that have a move. A picked-up card flies to the most likely place at once; the arrows lead to the
others. The game shows the symbols of the controller you hold: Xbox, PlayStation or Nintendo. A browser reveals a controller
only after its first press, so press any button once.

Opened in two windows, the game plays in one of them: stepping in closes the lift doors of the other.

## On a phone

Upright and on its side the game has a table of its own: value and house on the cards are about twice as large, the cards use the
whole width, and on its side the buttons move to the edges. One tap sends a card to its most likely place, dragging works too, and
*Comfort* in the menu changes that. It applies by itself when the shorter side of the window is under 500 pixels.

Tested so far in Chromium at phone sizes only. Safari, Firefox and real phones are still to be checked.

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
| `src/rules` | the rules of each game and its auto-resolve |
| `src/solver` | for each game: finds out whether a deal can be won and whether a game is lost; the simulated player, and the hints |
| `src/art/art-deco` | the cards, drawn by code |
| `src/app` | table, motion, score, languages |
| `src/app/games` | one description per game: where its piles lie, its rules, solver, levels and tutorial |
| `src/app/menu` | the pages of the menu |
| `src/app/deals` | the lists of deals |
| `src/app/challenges` | the daily challenges: goals, calendar days and lists |
| `tools` | makes the lists of deals |

Another language is one more file in `src/app/languages`. Another game is a set of rules, a solver, a list of deals and a description in
`src/app/games`; the table, the cursor, saving and the launch work from that description.

Every push to `master` runs the checks, and when they pass, [the same workflow](.github/workflows/ci.yml) puts that build on
GitHub Pages. It needs *Settings → Pages → Source: GitHub Actions*, once per repository.

## License

[MPL 2.0](LICENSE) for everything **except the music**: the songs in [src/app/music](src/app/music), made with ElevenLabs, are not for reuse, see the
[notice](src/app/music/NOTICE.md). The fonts Limelight and Josefin Sans are under the SIL Open Font License; the texts are in
[public/licenses](public/licenses) and ship with the game.
