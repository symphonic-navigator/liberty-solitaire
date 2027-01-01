# Solver, levels and honest odds

Status: **waiting for Chris's review.** Nothing is built yet.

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

**Open question for Chris: may a hint know the face-down cards?**

- **No (recommended).** It shows the best move by what you can see yourself, and can be wrong as you can. The game never gives
  away early whether the deal can be won.
- **Yes.** The solver shows a move that truly leads to a win. But "no move leads to a win" would then tell the truth about the
  deal before you give up, and a hint after every move would win every winnable deal.

## Ways to build it

| | For | Against |
|---|---|---|
| **Rate deals ahead, ship the list** (chosen) [C] | a new game starts at once; the solver gets minutes where a phone has seconds; the odds are counted, not estimated | a finite number of deals |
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
