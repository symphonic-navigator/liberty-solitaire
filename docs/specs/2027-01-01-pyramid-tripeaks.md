# Pyramid and TriPeaks

Status: **approved by Chris on 2027-01-02 (Vienna).** Built after [comfort, statistics and deal numbers](2027-01-01-comfort-statistics-deals.md), on the
base that [FreeCell and Spider](2027-01-01-freecell.md) brought: choice of games, tutorials, lists of checked deals.

Marks: **[D]** decided by Chris, **[C]** Claude's call in this spec. All but [D] is open to change.

## Why

Two short games beside three long ones. Nothing is built here, cards are cleared away: Pyramid is a small puzzle, TriPeaks is quick and
has rhythm. It would be a failure if they felt like a different program, or if they made the other three worse.

## Pyramid in short

**Take away pairs that add up to 13, until the pyramid is gone.**

```
                    [ 5 ]
                 [ 9 ] [ 2 ]                    7 rows, 28 cards, all face up
              [ N ] [ 4 ] [ 7 ]                 each card lies under two cards of the next row
                   ...
  [stock]  [waste]                              the other 24 cards
```

- A card is free when no card lies on it any more. Two free cards that make 13 go away together, whatever their houses:
  1 + Navigator, 2 + Pilot, 3 + 10, 4 + 9, 5 + 8, 6 + 7. **The Architect is 13 and goes alone.**
- The stock turns one card at a time onto the waste. Its top card is free too, and may also pair with the card right beneath it.
- The stock can be gone through **three times**; it shows how often is left. [C] One pass is hardly ever enough: see the numbers below.
- Won when the pyramid is gone. Cards left in stock or waste don't matter.

## TriPeaks in short

**Clear three peaks by always taking a card one higher or one lower.**

```
        [##]              [##]              [##]
     [##]  [##]        [##]  [##]        [##]  [##]           face down
   [##] [##] [##]    [##] [##] [##]    [##] [##] [##]         face down
 [ 4 ][ 9 ][ P ][ 2 ][ 7 ][ 7 ][ A ][ 3 ][10 ][ 6 ]           face up
  [stock]  [waste: 8]
```

- A free card goes on the waste if it is one higher or one lower than the card there, whatever its house: 7 or 9 on the 8.
  **The Architect and the 1 are neighbors**, so a run can go around. [C]
- A card turns face up as soon as nothing lies on it.
- If nothing fits, or you don't want it to, the stock gives one new card. There are 23 of them, once through.
- Won when all three peaks are gone.

## Playing

| | Mouse, touch | Keyboard, controller |
|---|---|---|
| TriPeaks: take a card | one click, or drag to the waste | Enter / A, once |
| Pyramid: take a pair | click one card, then its partner; or drag one onto the other | Enter / A on the first: the cursor jumps to a partner, arrows lead to others; Enter / A again |
| Pyramid: Architect | one click | Enter / A, once |
| next card, or turn the stock over | click on the stock | Space / X |

- In Pyramid all partners of the chosen card light up. Another click on it, Esc or B lets go. [C]
- With "Move cards by: one click" from the comfort settings, a Pyramid card with only one partner goes at once. [C]
  A touch screen doesn't do that by itself, though one tap moves cards there in the other games: whoever taps both cards of a pair would hit
  the card beneath with the second tap.
- Undo, redo, hint, left-handed, speed, statistics and "Start this deal over" work as in the other games. Deal codes are `P-20417` and
  `T-20417`.
- **A run in TriPeaks can be heard:** every card in a row sounds one note higher, and a card from the stock starts again from the bottom.
  It brings no points. [C] A game that wants you to take risks for points would need a score of its own.
- **Finish** is offered when a fixed routine wins without ever having two cards or pairs to choose from. [C] The weaker rule "just take
  anything" would give away many easy deals from the first move.

## Odds, levels and points

**TriPeaks: every deal we hand out can be won, and the header says so**, as in FreeCell and Spider. "Can be won" means: by somebody who
knew the hidden cards.

**Pyramid has the switch "solvable deals only", like Klondike.** [D] Without it, 1 in 20, 10 or 5 deals can't be won, depending on the
level. The header shows those odds, a win brings points, and after giving up the game tells the truth about the deal. With the switch on,
every deal can be won, without points.

Measured with a throwaway solver on random deals, before writing this:

| | can be won | sample |
|---|---|---|
| TriPeaks, Architect next to 1 | 98 % | 2,000 deals |
| TriPeaks, without that | 80 % | 60 deals |
| Pyramid, three passes | about 70 % | 300 deals |
| Pyramid, two passes | about 62 % | 300 deals |
| Pyramid, one pass | about 10 % | 300 deals |

The slowest Pyramid deal took about 3 seconds, TriPeaks 0.2. So the solvers are no risk here.

- **3,000 deals for each level** in each game. For every winnable one, the game's own rules have replayed the win. In Pyramid, 150, 300
  and 600 of them are proved to be unwinnable.
- Measured for the lists: TriPeaks 10,173 of 10,500 deals winnable. Pyramid 9,590 of 14,500 winnable, 4,005 proved to have no win, and 905
  (6 %) the solver left open; those are not in the game.
- Level as in the other games: a simulated player who sees only the face-up cards plays each deal many times; three equal parts. A first
  try in Pyramid won between 0 % and 100 % of the time depending on the deal, so the levels will really differ.
- Points **1,000 / 1,500 / 2,500**, as in FreeCell.

## Hints and lost games

- **The hint sees only what the player sees.** [D] TriPeaks: the longest run through the face-up cards, and among equal ones the one that
  turns over more. Pyramid: pairs that free other cards, and never one that makes the rest impossible. From the second pass on, every
  card in Pyramid has been seen, so there the hint may search for the win and lead along it.
- **Lost** comes only when it is proved. [D]
  - Pyramid, first pass: when a card in the pyramid can have no partner any more, because all four are gone or lie above or below it.
    That can be seen without knowing the stock. From the second pass on: when no sequence of moves wins.
  - TriPeaks: when the stock is empty and no sequence of moves turns over another card or wins.
- After giving up, the truth about the deal, with "Try it again", without points, where it could have been won.

## Winning

The launch, told by the shape of the game: **TriPeaks launches three towers, one from each peak. Pyramid launches a single, much larger
one.** They belong to the houses of the cards that lay at the tips. [C]

On the way there, towers show what has been done. Both are taken from the review, see below:

- **Pyramid: every pair becomes one tower of 13 floors,** the higher card below, the lower one on top, each in its own colours. It lights up
  and lifts off over the table in about a second. An Architect lifts off alone. Play goes on meanwhile; nothing waits for it.
- **TriPeaks: a cleared peak leaves a lit tower standing** where its tip lay, with a chord. Undo brings the card back.
- With "Reduce motion" the pair goes without the flight.

## Tutorials

Offered at the first visit, always in the menu, can be skipped; in all five languages and with every kind of control. Four small tables each. [C]

- **Pyramid:** take a pair; send an Architect away alone; free a card by clearing the two on it; pair with a card from the stock.
- **TriPeaks:** one higher or one lower; a run of several cards; from the Architect on to the 1; take a card from the stock when stuck.

## How it is built

- Two new rule packages, solvers and descriptions, as for FreeCell and Spider. **`src/engine` doesn't change**; every card of the pyramid
  or a peak is a pile of its own.
- The layout learns to place piles freely instead of only in columns, and the launch learns one and three towers. The other three games
  must look exactly as before.
- Pyramid first, then TriPeaks, in one pull request on top of the one for comfort, statistics and deal numbers.
- Merging waits until Chris has played it and says yes. [D]

## Done when

1. Klondike, FreeCell and Spider look and play as before; saves and scores load; `src/engine` is unchanged.
2. Every deal in the lists has a win that the rules accept up to the last card.
3. Both solvers are compared with a plain search on many small positions. "Lost" is never said where that finds a win.
4. Undo and redo restore every card, across a pair, a turned card and a stock turned over.
5. A whole game and the tutorial of each can be played with mouse, touch, keyboard and controller.
6. Value and house of every free card can be read on a desktop and a phone size. In the pyramid, those of covered cards too.
7. The launch runs with one and with three towers, and as a still picture where reduced motion is asked for.
8. Texts in all five languages; README up to date.

## The review note, point by point

Lyra's note `06-Review-and-Next-Games` proposes several things for these two games. Its [P] marks were checked one by one; nothing in them
contradicts what Chris approved here.

| Proposal | Taken? | Why |
|---|---|---|
| Show the numbers of Pilot, Navigator and Architect | **yes, in Pyramid** | Sums need numbers: 11, 12 and 13 stand beside the letter, always, without a setting. TriPeaks only needs the neighbor, and there the tutorial says the order |
| A pair stacks into one tower of 13 floors, lights up, lifts off | **yes** | 13 floors is what the game is about. It comes on top of the one great launch at the end, and must never make the player wait |
| Three peaks as three towers that light up when cleared and lift off at the end | **yes** | It was half there already: three towers at the end. Now they are also seen before it |
| Notes that climb with the run | **was in already** | |
| Honest odds, and the rules fixed before any deal is rated | **was in already** | Three passes through the stock, Architect next to the 1 |

## Not in this round

Other numbers of passes or a pyramid without a stock; points for runs; wild cards; a phone layout, which is a round of its own (ten cards
side by side in TriPeaks are as narrow as in Spider until then).

## Decided by Chris

1. **Pyramid can be switched, and points count only when playing with the risk.** [D] The same rule as in Klondike. TriPeaks stays with
   winnable deals and full points, because nearly all of them can be won anyway.
