# Plan: controller and full keyboard play

Spec: [controller and keyboard](../specs/2027-01-01-controller-keyboard.md). Each task starts with a failing test.

1. **Cursor** (`src/app/cursor.ts`). Places and targets from the legal moves, steps between them, pick up, put down, put back. Knows the
   game, but no keys and no screen. Tests over many random positions.
2. **Controllers** (`src/app/controllers.ts`). From what the browser reports in a frame to commands. Tests with made-up controllers:
   ghost, stuck button, stick, repeats, holding, unplugging.
3. **One window** (`src/app/seat.ts`, `game.ts`). A browser lock says who plays; the game can sleep and wake from its save.
4. **Table.** The cursor's frame, held cards over their goal, legal places, words for screen readers.
5. **App.** Keys and controllers become the same commands; moving through menu and messages (`src/app/focus.ts`); symbols; five languages.
6. **Browser tests:** a full game by keyboard only and by simulated controller only; two windows. Screenshots, README, pull request.
