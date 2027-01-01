# First playable Klondike

Status: **waiting for Chris's review**. Nothing is built before that.

Marks: **[D]** decided by Chris (Kumbu notes, 2027-01-01). **[C]** Claude's call in this spec, open to change.
Everything else follows from the notes in `/SWE/Liberty Solitaire/`.

## Why

Liberty Solitaire is a piece of art and nothing but solitaire: no ads, no account, no subscription. [D]
This first round proves the heart of it: **Chris plays a full game of Klondike with the Art Deco cards, wins it, sees the
four towers lift off and the score go up.** It comes out as a Claude artifact, because Chris wants to show the game from
the first playable version on. [D]

It would be a failure if it worked but felt like any other solitaire: generic cards, rubbery motion, waiting for animations.

## What you see

```
+--------------------------------------------------------------------------+
| Liberty Solitaire      This deal: 1,000      Score  0 0 3 0 0 0      [=]  |
|                                                                          |
|  [stock] [waste]                       [ Sun ] [Comet] [ Moon] [ Star]   |
|                                                                          |
|  [  1  ] [  2  ] [  3  ] [  4  ] [  5  ] [  6  ] [  7  ]                 |
|          [     ] [     ] [     ] [     ] [     ] [     ]                 |
|                  [     ] [     ] [     ] [     ] [     ]                 |
|                                                                          |
|  Undo  Redo                  [ Finish ]                       New game   |
+--------------------------------------------------------------------------+
```

- Dark burgundy table with faint sunrays. The card drawing is taken over from `Card.dc.html` unchanged in look.
- Each foundation belongs to one house and shows its sign while empty. [C] A card dropped on any foundation goes to its own.
- `Finish` appears only while auto-resolve is on offer.
- The menu `[=]` holds draw 1 / draw 3 (for the next deal), language, statistics (played, won) and the deal number.
- The game opens straight on the table: the saved game, or a new draw 1 deal.

## Rules

- Houses: Sun and Comet are red, Moon and Star are black. Values 1 to 10, Pilot, Navigator, Architect. [D]
- Seven columns of 1 to 7 cards, the last one face up; 24 cards in the stock.
- Columns build down in alternating colours. Any face-up run that is in order may move. Only an Architect goes on an empty column.
- Foundations build up by house from the 1. The top card may be taken back to a column. [C]
- Draw 1 or draw 3, with unlimited passes through the stock. [C]
- A card that becomes free turns over by itself, because nothing is decided there. Undo turns it back in the same step.
- Won when all 52 cards are on the foundations.
- Undo and redo are unlimited and cost nothing.

### Auto-resolve [D]

After each move the game plays the position out in the background with one fixed routine: put every card on its foundation
that fits, turn over what becomes free, draw, repeat. It never moves a card between columns. It is stuck once it has gone
through the whole stock with no card placed. If it wins, `Finish` is offered, face-down cards or not.

- It is a full win with full points. It speeds up as it runs; a second press skips to the launch.
- Undo is available while it runs (this stops it) and steps back card by card. Once the game is won, the result stands. [C]

## Score

The notes want harder deals to give more points. That needs the solver, which comes in a later round. Until then: [C]

- A win gives **1,000** points in draw 1 and **2,000** in draw 3. The gain is shown while you play.
- These are the **lowest** values there will ever be. Ratings can only add to them, so nobody loses points later.
- The game stores each win (deal number, draw mode, date) and adds the score up from that list. So the solver can rate old
  wins later, and the first wins are not thrown away.
- The same deal number with the same draw mode counts once.

Left out until the solver is there, because we only show real numbers: odds, the truth after giving up, levels, hints.

## Controls

| Input | Does |
|---|---|
| Drag, by mouse or finger | moves a card or a run; the legal pile with the most overlap takes it |
| Double click, double tap | sends the card to its foundation |
| Click on the stock, Space | draws; on an empty stock, turns the waste over |
| Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y | undo / redo (Cmd on macOS) |
| F | Finish, when offered |
| N | new game; asks first if one is running |
| Esc | puts the held card back, closes the menu |

Playing entirely by keyboard, and by controller, comes in a round of its own: both need the same cursor that jumps between
legal places. [C]

## Motion

Straight lines and clean arcs, quick start, long glide, exact stop. No bounce, no shaking.

- **Dealing:** cards glide from the stock into the columns, row by row, in under 1.5 s.
- **Everyday moves:** under 200 ms. A new input finishes the running motion at once; motion never blocks input.
- **Turning:** on the vertical axis, like a revolving door.
- **Onto a foundation:** the windows light up from the middle outwards.
- **Score:** digits roll like an old counter.
- **Win:** the four foundation cards grow into posters, the towers ignite one after the other and lift off, the house signs
  stay as constellations. About 8 s, any input skips it. This is a first, silent version; the full staging comes with the music.
- With "reduce motion" on in the system, cards appear in place and the win shows its final picture.

## Size

The card size follows from the window, so that the longest possible column always fits without scrolling. When a column gets
long, its strips move closer together, but the value and house of every face-up card stay readable. Aimed at 1280x720 and up.
On a tablet it plays by touch. A phone held upright works, but the values get small; a phone layout is a later round. [C]

## Languages

German, English, French, Spanish and Italian from the first version on. [D for the five; C for having them now] There are
few texts yet, so it costs little now and much later. One file per language; starts in the system's language, falls back to
English. A test fails when a language misses a text. A native speaker reads each one before release.

## How it is built

TypeScript, React, Tailwind, Vite, Vitest, pnpm. Electron later wraps the same build.

| Folder | Job | May import |
|---|---|---|
| `src/engine` | piles, steps, history, seeded shuffle, save and load | nothing |
| `src/rules/klondike` | layout, legal moves, win, auto-resolve step | `engine` |
| `src/art/art-deco` | house + value to shapes, palette | nothing |
| `src/app` | table, input, motion, score, languages | all of them |

- A test checks these import rules. React appears only in `src/app`.
- **Engine and rules:** a move is a list of small steps (take cards from here to there, turn this card). Undo runs them
  backwards, and the table animates the same list. The engine never mentions Klondike; the later FreeCell is the proof.
- **Deal number:** a whole number from 1 to 4,294,967,295 that seeds our own small random generator. A test pins known deals,
  so that a number means the same deal forever.
- **Saving:** after each move, in the browser: rules version, deal number, draw mode, moves. Loading replays the moves. A
  broken save is set aside and a new deal starts. Without storage the game still runs and says once that it can't save.
- **Fonts** (Limelight, Josefin Sans) ship with the game, together with their license texts. The game loads nothing from the net.

### Ways of drawing the table

| | For | Against |
|---|---|---|
| **React + SVG cards, moved by CSS** (chosen) [C] | sharp at any size, uses the card code as it is, readable by screen readers, easy to test | the launch must be drawn with care to stay smooth |
| Canvas or WebGL | most room for effects | text, input and accessibility all by hand; the cards lose their simplicity |
| A drag-and-drop library | quick start | fights our own motion and the rule "a new move finishes the running one" |

## Done when

1. Tests written first, all green: deals, every legal and illegal kind of move, undo and redo back to the start, save and load.
2. Auto-resolve tests: face-down cards and resolvable; face-down cards and stuck; draw 3 where the needed card never comes
   up; empty stock.
3. Random play over thousands of moves never loses or doubles a card.
4. A recorded full game is played through the real page in a browser up to the win, and the score goes up.
5. The artifact is online at **one link that never changes**, private until Chris makes it public. [D]
6. Chris has won a game on his own machine.

The artifact goes up as soon as a game can be played to the end, before the launch is polished, and is then replaced in place.

## Not in this round

Music and sounds, lift doors, solver with levels, odds and hints, "solvable deals only", typing in a deal number, controller,
GitHub Pages, Electron, AUR, further variants and art sets.

Proposed next round: music and lift doors, because they give the game its soul and the three songs already exist. [C]
