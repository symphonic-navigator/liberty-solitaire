# Solver, levels and honest odds

Status: **approved by Chris, 2027-01-01.** Hints know only what the player can see [D].

Marks: **[D]** decided by Chris, **[P]** proposed in the notes, **[C]** Claude's call in this spec. All but [D] is open to change.
Builds on the [first round](2027-01-01-first-playable-klondike.md) and on [lost games](2027-01-01-music-doors-lost-games.md).

## Why

Harder deals should earn more, and the game should be honest: it says how many deals can't be won, and after giving up it says
whether this one could. [D] It would be a failure if a number were guessed, or if the game called a winnable deal unwinnable.

## What you see

```
| Liberty Solitaire   Medium · 1,500 · 1 in 10 can't be won    Score 003000  [=] |

  Menu, from the next deal on           After giving up
  [ Draw 1 ] [ Draw 3 ]                 +--------------------------------------+
  [ Easy   ] [ Medium ] [ Hard  ]       | This deal could have been won.       |
    1,000      1,500      2,500         | [ New game ]  [ Try it again ]       |
  [ ] Solvable deals only, no points    |                 without points       |
                                        +--------------------------------------+
```

- **Levels:** Easy, Medium, Hard, for draw 1 and draw 3 separately. A new player starts with Easy and draw 1. [C]
- **When dealing,** the header shows level, possible gain and the odds of the level. It says nothing about this one deal. [D]
- **Giving up** is starting a new game while one is running. After the question that exists today, the truth appears: [D]
  - "This one could not be won. You gave it your best."
  - "This deal could have been won." With "Try it again", which brings no points. [P]
  - "Not even our solver knows." Only possible for a game begun before this version.
- **Solvable deals only** is a switch for every level. A win brings no points. [D] It counts in the statistics in a line of its
  own, with what it would have been worth. It is fixed when the cards are dealt. [P]

## Points

| | Easy | Medium | Hard |
|---|---|---|---|
| Draw 1 | 1,000 | 1,500 | 2,500 |
| Draw 3 | 2,000 | 3,000 | 5,000 |

[C] All of a level's deals give the same, because a value for each single deal would give away whether it can be won.

Wins from before this version are rated once by the same measure. They keep their 1,000 or 2,000 and can only gain. A deal
counts once, as today.

## How hard is a deal?

A simple simulated player plays each deal several hundred times. It sees only what a person sees, takes sensible moves and
sometimes picks differently. **The more often it gets stuck, the harder the deal.** [C] This is the "dead ends met" from the
notes, counted from the player's side.

The winnable deals of each draw mode are cut into three equal parts: Easy, Medium, Hard.

An unwinnable deal has no such measure, so those are mixed in on purpose [P], in these shares [C]:

| Easy | Medium | Hard |
|---|---|---|
| 1 in 20 | 1 in 10 | 1 in 5 |

The share is exact, because we make it. Among random deals, about 1 in 10 can't be won in draw 1, and 2 in 11 in draw 3
([Blake and Gent](https://arxiv.org/html/1906.12314v5): 90.480% and 81.945% winnable).

## Hints

A Hint button and the key H light up a card and where it goes. Free, as often as you like. [C]

A hint sees only what the player sees. [D] It shows the best move by the face-up cards, and can be wrong as anybody can. So the
game never gives away early whether the deal can be won. Where it finds nothing useful, it says so without calling the game lost.

When nothing looks useful and the whole stock has come up, the hint searches for a way to turn over another card and leads along
it, move by move. It often begins with a card taken back from a foundation, which is easy to miss: the game looks stuck and isn't.
The search uses only cards the player has seen. [C, after Chris met such a game on 2027-01-01]

## Ways to build it

| | For | Against |
|---|---|---|
| **Rate deals ahead, ship the list** (chosen) [C] | a new game starts at once; phones stay cool; the odds are counted, not estimated | a finite number of deals |
| Rate each deal in the browser before dealing | endless deals | waiting, hot phones, and many more undecided deals |
| Take over an existing solver | less to write | another language in the build, its own rules and license; ours is already fast enough |

The list holds **3,000 deals for each level and draw mode**, 18,000 in all, as plain deal numbers. Deals already played are left
out. After all 3,000, old ones come back without points. A script in the repository makes the list, so anybody can check it.

Deals on which the solver gives up are never in the list. That leaves out some very hard deals, but doesn't touch the odds shown.

The solver also ships with the game, for a game begun before this version, and for typed-in deal numbers later. It works in
short portions, like the detector for lost games, which stays as it is.

## What a throwaway test showed

Measured on 2027-01-01 with a quick solver in plain JavaScript, not part of the game:

| | Draw 1 | Draw 3 |
|---|---|---|
| Winnable / unwinnable / undecided, of 220 deals, up to 3 million positions each | 186 / 16 / 18 | 168 / 27 / 25 |
| Simple player's wins in winnable deals: hardest tenth, middle, easiest tenth | up to 1%, 47%, from 95% | 0%, 5%, from 35% |

So the solver is feasible, and the simple player tells deals apart well. Draw 3 is so much harder that it needs its own cuts.
On the 75 deals that both could decide, the fast search and one without its two main shortcuts never disagreed.

The finished solver, over 13,000 random deals for each draw mode and up to 200,000 positions each:

| | Draw 1 | Draw 3 |
|---|---|---|
| Winnable, proved by playing it out | 85.5% | 75.0% |
| Unwinnable, proved | 3.4% | 10.3% |
| Undecided, not in the list | 11.1% | 14.7% |
| The simple player wins, in an easy deal | at least 70.25% | at least 13.25% |
| The simple player wins, in a hard deal | less than 27.25% | less than 1.5% |

## Done when

1. Every "can be won" in the list comes with moves that the game's own rules accept up to the win.
2. Every shortcut of the solver is compared with a plain search that uses only the rules of the game, over many deals, before
   it is trusted. One contradiction removes the shortcut.
3. The simple player never wins a deal called unwinnable.
4. On random deals, the shares of winnable deals fit the published numbers, as far as the undecided ones allow.
5. A test counts the shares in the shipped list and compares them with the odds on the screen.
6. Old saves and scores survive, and no score gets smaller.
7. Texts in all five languages; played through in a browser; README up to date.

Since the artifact is public, it is replaced only after Chris has tried the new version and said yes.

## Not in this round

Typing in and sharing deal numbers, controller, sounds, phone layout, daily deal.
