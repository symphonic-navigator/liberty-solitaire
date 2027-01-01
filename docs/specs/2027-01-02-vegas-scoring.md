# Vegas scoring for Klondike

Status: **waiting for Chris's review.** Nothing is built yet.

Marks: **[D]** decided by Chris, **[C]** Claude's call in this spec. All but [D] is open to change.

## Why

In normal play only a full win counts. In Vegas every card you bring home pays, so a lost game can still be a good one. It would be a
failure if it felt like a casino that wants something from you, or if it mixed up the score that exists.

## The rules

| | |
|---|---|
| A game costs | $52, one dollar a card, paid with the first move |
| Each card on a foundation | +$5. Taken back down, -$5 [C] |
| Draw 1 | once through the stock |
| Draw 3 | three times through the stock |
| Ahead from | 11 cards |
| All 52 cards | +$208 |
| Time | doesn't matter |

These are the usual rules, as in the old Windows Solitaire ([ante, pay and time](https://documentation.help/Solitaire/sol28bz.htm),
[passes](https://solitaire.com/blog/vegas-solitaire-rules-scoring/)). All other rules are those of Klondike.

They are well balanced. A simple simulated player, 4,000 random deals each:

| | Average game | Ahead in | All 52 home |
|---|---|---|---|
| Draw 1, one pass | -$3.20 | 29 % | 3 % |
| Draw 3, three passes | -$4.50 | 24 % | 5 % |

A person who thinks ahead should do better.

## What you see

```
| Liberty Solitaire   Vegas · Draw 3 · pass 2 of 3    This game -$22   Balance +$41  [=] |

  Menu, Klondike, from the next deal on
  [ Draw 1 ] [ Draw 3 ]
  [ Points ] [ Vegas ]
  $52 to play, $5 for each card home. Three times through the stock.
```

- **Vegas is a choice within Klondike**, not a game of its own. Points stay the start. [C]
- In Vegas the levels and "solvable deals only" disappear from the menu, because they don't apply.
- **Both numbers are always there:** this game, and the balance of all games. So nobody has to choose between "Vegas" and "cumulative
  Vegas", as in Microsoft's game. [C] They roll like the score does.
- **The balance may go below zero, and nothing happens.** No credit, no top-up, no locked game. It can't buy anything. This fits Chris's
  decision for no coins. [D] "Back to zero" is in the statistics, after a question.
- When the stock is used up, its place shows a line through the circle.
- **Ending a game** is "New game", as today, and the question says what you take with you: "Cash out with 14 cards home, +$18?"
- After a win the towers launch as always, with +$208 in place of the points.

## Money and points stay apart [C]

- Vegas brings **no points**, and points games bring no money. The score across all games stays what it is.
- **The cards come from a really shuffled deck:** any random number, with no level and no picking. Deals from the lists that bring points
  are left out, so no one can look at a deal in Vegas first and then win it for points.
- A deal played again, or chosen by number or link, brings no money, as it brings no points.

## Honest, here too

- The odds in the header are measured for endless passes and would be wrong here. So the header shows none.
- After cashing out, the truth about the deal says which rules it is about: "With endless passes, this deal could have been won", or "This
  one could not be won, not even with endless passes."
- **Hints and "Finish" respect the passes.** They never show a way that needs one more than you have.
- **The message for a dead end** appears when no sequence of moves can bring another card home: "Nothing more to earn here." As with lost
  games it stays silent when unsure, and you can undo and go on.

## Undo

**Open question for Chris: is Undo free in Vegas?**

- **Yes (recommended).** As everywhere in this game. The money goes back with the card, and the pass too. The price: you can look through the
  stock and take it back, so the balance says less about luck.
- **No.** The strict way, and more thrilling: every draw counts. But a slip of the finger costs money, and hints stay free, so it would
  still not be a casino.

## How it is built

- A stacked pull request on top of FreeCell and Spider (PR 7) and the round of comfort, statistics and deal numbers.
- The rules of Klondike stay as they are. The number of passes used is counted from the moves played, so Undo and reload are right by
  themselves. A move that turns the waste over is refused when no pass is left.
- Each game ends as one line in the record: deal, draw, cards home, date. The balance is worked out from these lines, never stored.
- **Statistics:** own lines for Vegas under Klondike, for draw 1 and draw 3: played, balance, best game, average cards home, all 52 home.
- **Deal codes:** `V1-20417` and `V3-20417`, so that a shared Vegas deal opens as Vegas.
- Saved progress carries the Vegas lines along.

## Done when

1. Without choosing Vegas, everything is as before, and old saves and scores load.
2. Tests compare the money of made-up games with sums counted by hand, including Undo, cards taken back down and a reload in mid-game.
3. Draw 1 ends after one pass and draw 3 after three, by mouse, touch, keyboard and controller.
4. Over many random deals, every hint and every "Finish" can be played within the passes, and the dead-end message never contradicts a plain
   search that uses only the rules.
5. Texts in all five languages; tested in a browser on a desktop and a phone size; README up to date.

## Not in this round

Vegas for the other games, other stakes, a limit on the balance, worldwide leaderboards.
