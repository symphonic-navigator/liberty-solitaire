# Phone layout

Status: **approved by Chris on 2027-01-02 (Vienna).** Built on top of [comfort, statistics and deal numbers](2027-01-01-comfort-statistics-deals.md),
for all games.

Marks: **[D]** decided by Chris, **[C]** Claude's call in this spec. All but [D] is open to change.

## Why

Chris wants a phone mode. [D] The game already runs on a phone, but it is the desktop table made small, and the values are hard to read.
It would be a failure if it became a second game with its own rules, or if anything on the desktop changed.

Measured in the version with FreeCell and Spider, on a screen of 390 x 664 (upright) and 844 x 340 (on its side), which is about what
a browser leaves of a common phone. "After" comes from a throwaway draft.

| | Card width before | after | Height of the value before | after |
|---|---|---|---|---|
| Klondike, upright | 46 | 53 | 9 | 21 |
| FreeCell, upright | 41 | 46 | 8 | 19 |
| Spider, upright | 33 | 37 | 7 | 15 |
| All three, on its side | 33 | 58 | 7 | 17 |

(Pixels as a web page counts them. Height of the value means its font size.)

## When it applies

By itself, as soon as the shorter side of the window is under 500 pixels. Turning the phone switches at once, and the game goes on.
Tablets and desktops keep today's table. No switch in the menu. [C]

## The cards

- **The header grows, the picture moves down.** Value and house sign become about twice as large and share one line. Tower and figure
  stay whole, a little smaller, below it. Same colors, same drawing code. [C]
- Red keeps its zigzag edge and black its straight one, so they differ without color vision too.
- Strips in a column become taller, so that the whole header shows. Upright there is room for more: a covered card shows 0.6 card widths
  of itself (28 pixels in FreeCell, 11 before), and a long column closes up to 0.41, where the header is still whole.
- Cards move closer together, and the table uses the full width. What makes room is the gap, not the card.

## Upright

```
  [score]                [music] [menu]
  Klondike · Easy · 1 in 20 can't be won
  [stock][waste]      [ 4 foundations  ]
  [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ][ 6 ][ 7 ]
                 ...
  [Undo] [Redo] [Hint]        [New game]
```

- The name of the game leaves the header, where only "Lib..." was left of it. It still stands on the lift doors.
- Redo is missing on phones today and comes back, as a symbol if the words don't fit. This holds for all five languages.

## On its side

```
  [menu ]   [stock][waste]   [ 4 foundations ]   [ Undo   ]
  [music]   [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ][ 6 ][ 7 ]  [ Redo   ]
                         ...                     [ Hint   ]
  [score]                                        [New game]
```

- Header and footer move to the sides, because height is what is missing. Level and odds are then in the menu only. [C]
- **The last card of a very long column may run out of the picture at the bottom**, but at least its header always shows. So the cards
  needn't be small all the time for a column that hardly ever happens. [C]

## Playing with a finger

- **One tap moves the card**, to the place where "one click" from the comfort settings sends it. On touch this is the start; with a mouse,
  drag and double click stay the start. The setting can change both. [D]
- Dragging always works too. The held card floats above the finger, so that the finger doesn't cover it. [C]
- A second tap on the same spot right after a move does nothing, so that a habitual double tap doesn't move two cards. [C]
- The gaps between columns belong to the nearest column, and a tap just beside a movable card counts for it. [C]
- Every button is at least 44 pixels high. Cards in FreeCell and Spider are narrower or about that; taps there are forgiving, and Undo is free.
- No zooming by double tap, no pulling the page to reload it, no selecting of text, no menu on a long press.

## Everything else on a phone

- Camera notch and the bar at the lower edge cover nothing.
- Menu and its pages, lift doors, messages, tutorials and the launch are checked in both positions. Messages never cover
  the card they talk about. In Spider the eight towers start in two rows of four when upright. [C]
- Known already: "Systemsprache" doesn't fit its button in the menu.
- The left-handed table works in both positions; on its side the buttons swap sides too. [C]

## How it is built

- The layout gets a second set of measures, chosen by the size of the window. It still asks each game only for its piles, so Pyramid and
  TriPeaks bring their places and get the phone table with them. Their rows overlap in their own way, so whoever comes second
  checks both together.
- The art set gets the height of the header as an input. Today's height draws exactly today's card.
- Rules, solvers, deals, saves and points don't change.
- One pull request with a preview of its own. Merging needs Chris's yes after playing.

## Done when

1. On desktop and tablet sizes, table and cards are drawn as before; tests compare them.
2. Upright on 360 x 560, 390 x 664 and 430 x 740, on its side on 640 x 300, 844 x 340 and 930 x 380: all piles inside the window; the value of every open card visible in every
   column up to an Architect-to-1 run on six closed cards; font at least 14 pixels, in Spider at least 13.
   Spider's columns can get longer than that; then the strips shrink, as they do today.
3. A whole game of each kind can be won by tapping alone, and by dragging alone, with touch in a real browser.
4. Turning the phone in the middle of a game, a drag or a launch loses nothing.
5. All texts fit in all five languages. README up to date.
6. Chris has played it on a real phone. Here only Chromium can be tested, so Safari and Firefox are open until then, and the README says so.

## Not in this round

An icon on the home screen, without the browser's bars, and playing offline: it would fit well as the next small round. Also an app
store, vibration, and a layout of its own for tablets.

## Checked against Lyra's review

Chris asked to check the proposals in `/SWE/Liberty Solitaire/06-Review-and-Next-Games.md` (Kumbu) rather than take them blindly.

| Proposal [P] | Taken? |
|---|---|
| Open the columns further, 0.5 card widths or more | **Yes, 0.6.** The draft had 0.48, which was only as much as the header needs. More helps the finger. On its side there is no height for it: 0.36. |
| Value and sign about half as large again | **Yes, and further:** about twice as large. Half as large again would leave Spider at 11 pixels, which is still small. |
| Narrower gaps and margins | **Yes**, as planned. |
| Title cut off, "Systemsprache" too wide | **Yes**, as planned. |
| On its side the cards are sized for the longest possible column | **Solved**, as planned: bars at the sides, and the last card of a very long column may run out at the bottom. |

## Decided by Chris

1. **One tap moves a card on a phone.** [D] A finger covers a small card while dragging, and a tap is what
   people expect there. Dragging works as well, and the desktop starts as before.
