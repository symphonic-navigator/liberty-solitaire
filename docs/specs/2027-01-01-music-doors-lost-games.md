# Music, lift doors and lost games

Asked for by Chris on 2027-01-01, after winning the first game: build the music and the lift doors, and a detector for lost
games. Builds on the [first round](2027-01-01-first-playable-klondike.md). Marks as there: **[D]** Chris, **[C]** Claude.

## Lost games

- A game counts as lost as soon as no sequence of legal moves can turn over another face-down card. [D]
- All moves are tried: part of a run (two or three cards moved to another column), cards taken back from a foundation, and any
  number of passes through the stock. [D for trying everything, partial runs named by Chris]
- It must never end a game that could still be won, nor trap the player. [D] So: [C]
  - Winning needs every card face up, so "no card can be turned over any more" proves the loss.
  - If the search reaches its limit first, the game says nothing. It never guesses.
  - With no face-down card left, a game counts as lost when it can't be won any more. In draw 3 the stock can still be blocked
    then. (Until 2027-01-01 nothing was called lost there, and Chris met a stuck game without a message.) This gives nothing
    away, as no card is hidden any more.
  - The message locks nothing. Undo, playing on and a new game all stay possible; after an undo the game looks again.
- Silence does not mean that a game can be won. Only the full solver of a later round can know that.
- When a game is lost, the windows in the towers go dark, and a message says so. An undo lights them again. [C]
- The search runs in short portions between frames, starting a moment after each move. It is tested against a second, plain
  search that uses nothing but the rules of the game.

## Music

The three songs, all in the game. [D]

- **First Flight** starts with the press on the call button, then **Velvet Orbit**, in turns. Both songs fade out at their end,
  and the next one begins within that fade, so there is never a gap. [C]
- **Four Towers** at the win: it starts in its countdown, so that the lift-off in the music (72.7 s) falls on the first
  ignition. The other towers ignite every two beats. The song then floats on behind the final picture. [C, after the studio's
  rule that the big moment lands on the drop]
- One button and the M key switch the music off and on; the menu has a volume. Both are remembered. It rests while the page is hidden. [C]
- The music has its own folder and notice and is not under MPL. [D]

More songs, and sounds for the cards, are a later round.

## Lift doors

- The game opens with closed doors and one button. Pressing it starts the music, the needle swings, the doors open and the cards are dealt. [D for the idea, C for the details]
- After a win the doors close over the sky and open onto the new table.
- An ordinary new game comes without doors, because motion never makes anybody wait. While the doors open, the game takes input already.
- With "reduce motion" the doors are simply gone after the press.
