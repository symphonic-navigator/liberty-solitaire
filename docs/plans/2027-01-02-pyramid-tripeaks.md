# Plan: Pyramid and TriPeaks

Spec: [Pyramid and TriPeaks](../specs/2027-01-01-pyramid-tripeaks.md).

1. **Rules** of both games, each card of the pyramid and the peaks a pile of its own. `src/engine` stays as it is.
2. **Solvers and simulated players**, compared with a plain search that uses only the rules. Each win is replayed through the rules.
3. **Lists**: 3,000 winnable deals for each level; for Pyramid also proved unwinnable ones, 1 in 20, 10 and 5.
4. **The table**: piles at free places, in all three views; steering in all directions; choosing a pair by click, drag, key and controller.
5. **Descriptions, tutorials, texts** in five languages; notes that rise with a run; the launch with one and three towers.
6. **Browser tests** for whole games by mouse, touch and keyboard, tutorial, hint, undo, reload, giving up, reduced motion. Screenshots on a
   desktop and a phone. README, pull request, a preview of its own.

Choices made here:

- **The passes through the stock are counted by two cards nobody sees.** A table is all that the engine knows and can take back, so undo and
  saves bring the count back without a change to the engine.
- **The number of a card is its place in the deal.** So the cards from the tips, whose towers lift off, can be told after they are cleared.
