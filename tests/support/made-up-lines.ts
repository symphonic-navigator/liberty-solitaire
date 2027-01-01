import type { Line } from '../../src/app/record'

const line = (at: number, won: boolean, winnable: Line['winnable'], time = 200_000, moves = 140, more: Partial<Line> = {}): Line =>
  ({ deal: at, mode: 1, level: 'easy', at, won, winnable, time, moves, ...more })

/** Finished games of Klondike, not in the order of time. What they come to was counted by hand in the tests. */
export const MADE_UP: readonly Line[] = [
  line(1, true, 'yes', 300_000, 98),
  line(2, false, 'yes', 1000, 3),
  line(5, true, 'yes'),
  line(3, true, 'yes', 192_000, 120),
  line(4, false, 'no', 50, 1), // Doesn't end the row of 3, 5 and 6.
  line(6, true, 'yes'),
  line(7, false, 'unknown'),
  line(8, true, 'yes'),
  line(9, false, 'no', 70_000, 80, { level: 'medium' }),
  line(10, true, 'yes', 425_000, 131, { mode: 3, level: 'hard' }),
  line(11, false, 'yes', 425_000, 131, { mode: 3, level: 'hard' }),
  line(12, true, 'yes', 1, 1, { solvable: true }),
]
