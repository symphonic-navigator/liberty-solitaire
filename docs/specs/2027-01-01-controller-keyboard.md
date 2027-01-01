# Controller and full keyboard play

Status: **approved by Chris, 2027-01-01.** The cursor stops only at playable cards [D].

Marks: **[D]** decided by Chris, **[P]** proposed by Lyra in the notes, **[C]** Claude's call in this spec. All but [D] is open to
change. Builds on the [first round](2027-01-01-first-playable-klondike.md).

## Why

Full controller support [D], and full keyboard play: **a whole evening with the game, from the lift doors through the menu to
the launch, without touching the mouse.** It would be a failure if it worked but the cursor felt like steering a mouse
pointer with a stick: many presses for one move.

## One cursor for both

```
   [stock] [ 7 ]               [Sun 3] [     ] [     ] [Star 2]
                                 : :                               ::  a place the held card may go to
   [ 9 ] [ Q ] [ 8 ] [ 5 ] [ K ] [ 4 ] [ J ]
         +=====+                                                   ==  the cursor: a bright double frame
         |  4  |  <- held, hovers over the chosen place
         +=====+
   Undo [LB]   Redo [RB]   Hint [Y]      (A) Put down  (B) Put back      New game
```

- **The cursor stops only where something can be done:** at cards with a legal move, and at the stock. [P] On a run it stops at
  each card from which the run can be moved.
- **Picked up, the card flies to a legal place at once** and hovers there. Left and right go through the other legal places, which
  all glow faintly. [C]
- **The first place offered is the foundation,** if the card fits there; otherwise the nearest column. [C] So pressing A twice sends a
  card to its foundation, as the notes want it [P], at any speed and without a double-press timer. Where the card fits only in a
  column, A twice brings it there. Most moves are just that: **A, A.**
- After a move the cursor stays with the moved card, or goes to the nearest place where something can be done. After sending a card
  home, it goes to the place nearest to where the card came from, because that is where something new lies open. [C]
- After drawing with X or Space it goes to the drawn card if that can be played, otherwise it stays where it is. Drawing with A on
  the stock keeps it on the stock, so that quick presses never play a card by accident. [C]
- Left and right go from column to column and around the edge; up and down go through a column, and from its top to the upper row. Every
  place can be reached from every other. [C]
- The cursor glides in about 100 ms and never makes anybody wait. It appears with the first arrow key or controller input and
  goes when the mouse moves. [C]
- It doesn't judge: it stops at a pointless legal move as well. For advice there is the hint. [C]

**What this gives away:** a card that the cursor skips has no move. Chris chose this [D] over a cursor that stops at every face-up
card, because it takes few presses, everything needed to see it lies open on the table, and our convention is to show players
what they can do.

## Controls

| Does | Controller (Xbox names) | Keyboard |
|---|---|---|
| move the cursor | D-pad, left stick | arrow keys |
| pick up, put down; on the stock: draw | A | Enter |
| put back | B | Esc |
| draw from anywhere | X | Space |
| hint | Y | H |
| undo / redo | LB / RB | Ctrl+Z / Ctrl+Shift+Z |
| menu | Menu | Esc, with no card held [C] |
| finish, when offered | View, held for half a second | F |
| skip to the launch, skip the launch | View again / any button | F again / any key |
| new game, music | in the menu | N, M, or in the menu |

- The layout is Lyra's. [P] All of today's keys stay. Held directions repeat; a stick counts from half its way on.
- **The menu and all messages** work with both: up and down go through the buttons, left and right change a value, A presses, B closes.
  The menu gets a "New game" button at its top, because a controller has no spare button for it. The language becomes a row of
  buttons, because a browser's own list can't be opened by controller. [C]
- The link to GitHub is skipped by the controller. Browsers let nobody open a new page that way reliably. [C]
- Screen readers are told where the cursor is and which card is held. [C]

## Button symbols

- The buttons at the bottom show what triggers them, and the middle says what A and B do right now. [P for showing them, C for where]
- The first controller found decides the symbols [D]: the first that sends a real input; before that, one with the `standard`
  mapping. [P] If the player takes another controller, or the keyboard, the symbols follow. [P] With the mouse there are none, as today.
- Three sets: **Xbox** (A B X Y), **PlayStation** (cross, circle, square, triangle), **Nintendo**. Anything unknown gets Xbox. [C]
- What counts is the place of a button. On a Nintendo controller, the lower button picks up, and it is correctly shown as B. [C]

## Reading controllers

- **All connected controllers are read in every frame,** never only index 0. [D] Buttons of all are merged; for the stick, controllers
  with `standard` mapping go first. This is the studio's convention.
- A button that is already down when a controller appears does nothing until it was let go. So a ghost with a stuck button
  can't play. Since browsers hide a controller until its first press, that first press only wakes it: the doors then show the
  button to press. [C]
- Controllers without `standard` mapping get the same button numbers. Some will then have wrong buttons. Settings for
  this are not in this round. [C]

**Two windows.** A browser feeds a controller to every visible window. In Seraphfall, one controller played two games at once, and the
lesson was to build the guard before the first test. Here the lift doors are the guard: [C]

- Only one window plays. Stepping in somewhere else closes the doors of the first one, and its music stops.
- Behind closed doors nothing is saved and no controller is heard. "Step in" there, by mouse or key, takes the saved game over.
- This also ends a flaw of today: two open windows overwrite each other's running game.

**Music.** "Step in" by controller opens the doors everywhere. Whether the music starts with it is up to the browser: Chromium and
Firefox from 155 on count a controller button as a real press, Safari doesn't seem to. Otherwise the music starts with the
first key or click. ([W3C](https://lists.w3.org/Archives/Public/public-webapps-github/2026Jul/0272.html),
[Firefox](https://bugzilla.mozilla.org/show_bug.cgi?id=1679817), [Safari](https://bugs.webkit.org/show_bug.cgi?id=217675))

## Ways to build it

| | For | Against |
|---|---|---|
| **A cursor that knows the rules, inputs become commands** (chosen) [C] | few presses; keyboard and controller can't drift apart; testable without a screen | the menu needs its own, simpler navigation |
| Make every card a button and move the browser's focus | nearly free for the keyboard | the order on the page isn't the order on the table; no way to say "only legal places" |
| A free pointer on the stick | no rules needed | slow and tiring, the failure named above |

The cursor knows nothing of keys or buttons, and the part that reads controllers knows nothing of cards. No new library.

## Done when

1. Tests first: on thousands of random positions the cursor stops only at legal moves, and each place can be reached from each other.
2. The recorded full game is won in a browser twice, from the lift doors to the new game: once by keyboard only, once by a
   simulated controller only.
3. Tests with simulated controllers: a ghost at index 0, a stuck button, two controllers, unplugging while a card is held.
4. Two windows: only one plays, and neither loses the running game.
5. Mouse and touch work as before. Texts in all five languages. README up to date.

**Only Chris can check,** because I have no real controller: whether it feels right (speed of repeats, stick, holding View), whether
his controllers are recognised and get the right symbols, whether the Keychron stays quiet, whether the music starts, and
whether the browser hands the controller to the game inside a Claude artifact. On GitHub Pages that last question doesn't arise.

He gets a private preview first. Merging, and replacing the public artifact, need his yes.

## Not in this round

Rumble, own key or button layouts, auto-resolve that starts by itself, sounds, phone layout.
