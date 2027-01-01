# Comfort, statistics and deal numbers

Status: **approved by Chris on 2027-01-01.** Built after [FreeCell](2027-01-01-freecell.md) and [Spider](2027-01-01-spider.md) are merged,
and written for all three games.

Marks: **[D]** decided by Chris, **[P]** proposed by Lyra in the notes, **[C]** Claude's call in this spec. All but [D] is open to
change.

## Why

Three small things that people miss every day: play the way your hand likes it, see how you are doing, and give a friend the same deal.
It would be a failure if a new player met a wall of switches. So everything starts as it is today, and the menu gets shorter.

## The menu

The menu is one long page today. It becomes a short one with pages behind it. [C]

```
  Menu
  [ New game ]   [ Start this deal over ]
  [ Klondike ] [ FreeCell ] [ Spider ]
  From the next deal on:  level, draw 1 or 3, houses ...
  [ Statistics ]  [ Comfort ]  [ Deal number ]
  [ Sound and language ]  [ Keep my progress ]  [ How to play ]
```

Esc or B goes back one page, then closes. Every page works with mouse, touch, keyboard and controller.

## Comfort

| Setting | Choices, first one is the start | What it does |
|---|---|---|
| Move cards by | drag and double click · one click | One click sends the card, or the run from that card on, to its most likely place. Dragging still works. |
| Speed | normal · fast · no motion | Fast halves all travel times. No motion is what "reduce motion" in the system does today; that system setting always wins. |
| Table | right-handed · left-handed | Left-handed mirrors the upper row: the stock is on the right, the foundations on the left. Columns keep their order. |
| Contrast | as the system · high | Black table, brighter outlines around cards, places and the cursor, buttons in plain black and white. |
| Time and moves | hidden · shown | A small line beside the score. |

- **One click, where to?** To the place a held card flies to first today: foundation, then the nearest column, then a cell. In Spider
  the best column, as its double click does. If no move is legal, nothing happens. [C]
- **Right click on the table is Undo**, always, without a setting. Only for a mouse: a long press on a touch screen does nothing. [C]
- **Start this deal over** takes back every move. It is still the same game with its points, and Redo brings the moves back. [C]
- **High contrast leaves the card art alone.** [C] The cards are the heart of the game, and red and black already differ in shape as well
  as in color. Chris sees a picture of it before it is merged.
- **Left-handed, drawn for Klondike:** foundations in places 1 to 4, waste in place 5, stock in place 7. The waste still fans to the right, so the
  value of every card stays readable.

### With a screen reader

Today the cursor already says where it stands. New: [C]

- After each move it says what happened: "Moon 5 to column 3. Turned over: Sun 9."
- The key **T** reads the table: the pile under the cursor first, then all others.
- Hints, lost games and the end are spoken too.

Automated tests can check the words, but not how it feels. That needs somebody with a real screen reader, so the README won't claim more
than was tried.

## Statistics

A page of its own, one tab for each game and one for all together:

```
  Klondike                     Easy    Medium   Hard
  Played                         41        18      6
  Won                            29         9      2
  Could not be won                2         2      1
  Won of those that could       74 %      56 %   40 %
  Best time                    3:12      4:40   7:05
  Fewest moves                   98       112    131
  Most wins in a row              7         3      1
```

(Example numbers.) Klondike has this for draw 1 and draw 3, Spider for one and two houses.

- **The win rate leaves out deals that could not be won.** [C] After giving up, the game already tells the truth about the deal; it
  would be unfair to count that as a defeat. If even the solver doesn't know, the deal counts as one that could be won.
- **Wins in a row** is a record, nothing more: no reminder, no warning, no link to days. An unwinnable deal doesn't end the row. [C]
  This fits Chris's decision against any pressure to play daily. [D]
- **Time** runs from the first move to the win, and stands still while the menu is open, the doors are closed or the window is hidden.
- **Moves** are those that led to the win. Moves taken back don't count, because Undo is free here.
- "Solvable deals only" keeps its own line, as today. [P] Deals without points because they were played before count nowhere, as today.
- **Games from before** have no time, moves or level for defeats. Their totals stay visible in one line, "Before statistics by level:
  12 played, 7 won". Nothing is guessed.
- **Reset**, for each game, after a question. It only starts the count anew: score and deals already played stay. [C]
- Nothing leaves the device. [D: no telemetry]

## Deal numbers

Every deal already has a number. New is that you can type it in and pass it on.

- **The code says the game too**, because the same number is another deal in another game:

| Code | Means |
|---|---|
| `K1-20417`, `K3-20417` | Klondike, draw 1 or draw 3 |
| `F-20417` | FreeCell |
| `S1-20417`, `S2-20417` | Spider, one or two houses |

- Allowed are whole numbers from 1 to 4,294,967,295, as many as there are different shuffles in the game's generator. A bare number means
  the game and options chosen right now. Anything else gets a friendly sentence, not an error.
- **Share** copies text, for example after a win: "Liberty Solitaire, Klondike, draw 3, deal K3-20417. Won in 4:12 with 131 moves." and
  the link `https://symphonic-navigator.github.io/liberty-solitaire/#K3-20417`. While playing, the same without the result.
- The link always leads to GitHub Pages, from the artifact as well, because an artifact can't be counted on to see what follows the `#`. [C]
- **Opening a link** shows the lift doors with the deal's name on them. Stepping in deals it. If a game of that kind is running, the game
  asks first, as it does for a new game; "Keep playing" changes nothing. The code then leaves the address, so that a reload doesn't
  deal it again.
- **A deal chosen by number or link brings no points** and doesn't count in the statistics. [D] It won't be dealt with points
  later either.
- **No promise about such a deal.** The header shows its level, measured on the spot, and "chosen by number" instead of the odds.
  Otherwise the game would claim for FreeCell and Spider that it can be won, which nobody has checked. After giving up, the solver
  looks, and may have to say "Not even our solver knows". [P for that message]
- Spider's level may take too long to measure. If it takes over a second, the header leaves the level out.

## Keep my progress

The browser can lose score and statistics. So: [P]

- **Save to a file**, or copy as text where a page may not save files, as may be the case in an artifact.
- **Load** from a file or pasted text. It shows first what it holds ("84 games, score 61,500, from 3 January") and asks.
- **Loading adds, it never deletes.** [C] Games known already are skipped, so loading the same file twice changes nothing. For the totals from before
  there were levels, the larger ones win, because they can't be told apart.
- Running games are taken over only where this device has none of that kind. Settings stay as they are here.
- A file that is damaged or from a newer version is refused as a whole, and nothing changes.

That is also the way from one device to another, without an account or a server. It is not automatic, and the page says so.

## How to play Klondike

The short tutorial of FreeCell and Spider, now for Klondike too: five small tables. Build in a column; turn over a card; draw from the
stock; move an Architect to an empty column; send a card home. Always in the menu, and never offered by itself, because today's players
know the game. [C]

## How it is built

- Three pull requests in this order, each playable on its own: menu and comfort with the tutorial; statistics; deal numbers and progress.
- `src/engine` and the solvers don't change. The shuffle must never change, because codes would mean other deals. A test holds one known
  deal for each game.
- The saved record gets one line for each game: code, level, won or not, whether it could have been won, time, moves, date. All statistics are worked
  out from these lines and never stored. The score is worked out as today.
- Left-handed is a second table of places in the layout. Cursor and mouse follow the layout, so they need nothing of their own.

## Done when

1. With no setting touched, table, controls and score are as before; only the menu looks different. Saves and scores from before load.
2. Each setting works in all three games, and survives a reload.
3. Whole games can be won with one click moves, and left-handed with mouse, keyboard and controller.
4. A test plays a list of made-up games and compares every number on the statistics page with one counted by hand.
5. Codes and links deal the same cards on every device; nonsense after the `#` starts the game normally.
6. Saving, clearing the browser and loading brings back the same score and statistics. Loading twice changes nothing.
7. Texts in all five languages; tested in a browser on a desktop and a phone size; README up to date.

## Not in this round

Daily challenges, badges, ranks and journeys; Vegas scoring; themes, card backs and own photos, which come later [D]; a phone layout;
automatic saving in a cloud; worldwide leaderboards; changing keys; deal numbers that match Microsoft's.

## Decided by Chris

1. **A deal chosen by number or link brings no points.** [D] Otherwise anybody could look up easy deals and collect points, and the score
   would mean nothing. Friends can still compare time and moves.
