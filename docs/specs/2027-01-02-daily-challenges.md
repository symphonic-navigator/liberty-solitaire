# Daily challenges

Status: **approved by Chris on 2027-01-02.** Built on the branch of
[comfort, statistics and deal numbers](2027-01-01-comfort-statistics-deals.md), because it needs its menu, links and progress file.

Marks: **[D]** decided by Chris, **[P]** proposed by Lyra in the notes, **[C]** Claude's call in this spec. All but [D] is open to
change.

## Why

A small fresh thing each day, the same for everybody, with a clear goal. It would be a failure if a day off felt like a loss. So
nothing expires, nothing counts days in a row, and nothing calls the player back. [D]

## What the player sees

The menu gets a button **Challenges**. It opens a page with a calendar. On the title, the doors and the table nothing blinks or
reminds. [C]

```
  Challenges                     <  January 2027  >

  Mo  Tu  We  Th  Fr  Sa  Su
                   1   2   3      a small sign for each challenge done;
   4   5   6   7   8   9  10      a golden tower when all of a day are done

  Saturday, 2 January                               [ Share ]
  Klondike, draw 1   Medium   Bring all four 5s home    done
  FreeCell           Hard     Win                       [ Play ]
  Spider, one house  Easy     Win in at most 150 moves  [ Play ]
```

(Example goals.)

- **One challenge a day for each game.** Draw 1 or 3, number of houses and level change from day to day.
- **Every past day stays open to everybody**, back to 1 January 2027, the day this game was born. [D for no expiry, C for the first day]
  Done today or a year later is the same. Days not played look neutral, not missed.
- Days to come are closed, so that there is something new tomorrow. "Today" is what the device's clock says. [C]
- **Share** copies a link to the day. Whoever opens it steps through the doors and stands before the same challenges. [C]

## Goals

Three kinds, so that days feel different. [D]

| Goal | Example | How long |
|---|---|---|
| Win | "Win this deal" | a whole game |
| Win with few moves | "Win in at most 150 moves" | a whole game with some thought |
| Part of the way | Klondike, FreeCell: "Bring all four 5s home". Spider: "Finish three towers" | short |

- **Every goal can be reached, and we have proof**: for each one the list was made from a run of moves that the rules have replayed.
- Moves taken back don't count, as in the statistics. So Undo is a tool here, not a cheat. Hints are allowed too; they lead to a win and
  don't know the move limit.
- **No goals against the clock.** They would add the very pressure we leave out, and shut out people with slow hands.
- A limit must mean something: the simulated player behind our levels has to miss it in most of its wins. A first test on 40 deals each
  found wins with a median of 103 moves in FreeCell, 127 and 178 in Spider and 222 in Klondike with draw 1. The last is long, so
  Klondike's wins must be shortened first. If that fails, Klondike gets no move limits rather than empty ones.

## Playing one

- The running games wait, as they do during the tutorial. **One challenge can be in progress**; it survives a reload. Starting another
  one asks first. [C]
- The header names day, level and goal. With a limit or a part of the way it counts along: "87 of 150 moves", "2 of 4".
- Over the limit, a quiet line says so, and that Undo brings moves back. Playing on is always possible.
- **Done:** after a win the towers lift off as always. After a part of the way a sign says "Challenge done", with "Play on" and "Back to the
  calendar".
- Start over as often as you like. Giving up needs no verdict, because the goal can be reached; it leads back to the calendar.
- The message that a game is lost doesn't come for a part of the way, because that goal might still be reachable.
- Everything works with mouse, touch, keyboard and controller, and is read out by a screen reader.

## What it brings

- **A mark in the calendar, and no points.** [D] Every challenge can be won for certain, and you decided for Klondike that
  deals with that certainty bring none.
- Challenges stay out of win rates and best times, since they can be tried without end. The statistics page shows one line:
  "Challenges done: 12".
- Marks are part of "Keep my progress". Loading only ever adds some.

## How it is built

- **A list that ships with the game** holds 1,000 challenges for each game: deal, options, level, goal. Day 1 is entry 1, and so on, without
  a server. That lasts until September 2029. Later updates add to the end; should none come, it starts again from the front.
- **An entry never changes** once it is published, or two friends would play different things on the same day. A test guards this.
- The deals are in none of the normal lists, so a challenge never takes away a deal with points.
- Two other ways were weighed: picking from the normal lists by date (no new list, but deals would meet twice, and a move limit
  couldn't be proved), and making a challenge up on the device (endless, but each start would take time and could fail).
- Each game describes its own goals. **Pyramid and TriPeaks** bring their list when they arrive, and every day since 1 January 2027 then
  gets theirs. A day that was complete keeps its golden tower. [C]
- `src/engine` and the shuffle don't change.

## Done when

1. Every goal in the list has a run of moves that the rules accept and that reaches it; for limits, within the limit.
2. The same day gives the same challenges on every device, also around midnight and when the clocks change.
3. Playing a challenge leaves running games, score, win rates and "already played" untouched.
4. A challenge can be started, left, taken up after a reload and done, with mouse, keyboard and controller.
5. Marks survive saving, clearing the browser and loading.
6. Texts in all five languages; tested in a browser on a desktop and a phone size; README up to date.

## Not in this round

Badges, ranks and journeys: decided [D], but tonight you named only the daily challenges, so they come later and can build on these marks.
Reminders, rows of days, worldwide rankings: not planned at all.

## Decided by Chris

1. **Challenges bring no points, but a mark in the calendar.** [D] With points, every past day would be a store of
   certain wins, and the score would say less.
2. **Three kinds of goals.** [D] Only "win" would be quicker to build, but then it is a daily deal more
   than a challenge.
