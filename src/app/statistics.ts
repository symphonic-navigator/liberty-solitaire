import type { Level } from './deals/list'
import type { GameRecord, Line } from './record'

export interface Numbers {
  readonly played: number
  readonly won: number
  /** Given up, and nobody could have won them. */
  readonly impossible: number
  /** From 0 to 1, of the deals that could be won. A deal that even the solver doesn't know is one of them. */
  readonly rate: number | null
  readonly bestTime: number | null
  readonly fewestMoves: number | null
  /** The longest row of wins. A deal that could not be won doesn't end it. */
  readonly row: number
}

/** Everything that the statistics page shows for some finished games. */
export function numbersOf(lines: readonly Line[]): Numbers {
  const wins = lines.filter((line) => line.won)
  const impossible = lines.filter((line) => !line.won && line.winnable === 'no').length
  const fair = lines.length - impossible
  const least = (values: number[]) => (values.length ? values.reduce((a, b) => Math.min(a, b)) : null)
  let row = 0
  let now = 0
  for (const line of lines.toSorted((a, b) => a.at - b.at)) {
    if (line.won) row = Math.max(row, ++now)
    else if (line.winnable !== 'no') now = 0
  }
  return {
    played: lines.length, won: wins.length, impossible, rate: fair ? wins.length / fair : null,
    bestTime: least(wins.map((line) => line.time)), fewestMoves: least(wins.map((line) => line.moves)), row,
  }
}

/** The games with points, which are all but those under "solvable deals only". */
export const linesOf = ({ lines }: GameRecord, mode?: number, level?: Level) =>
  lines.filter((line) => !line.solvable && (mode === undefined || line.mode === mode) && (level === undefined || line.level === level))

/** How many games under "solvable deals only" were played since the count began. */
export const solvablePlayedOf = ({ solvablePlayed, lines }: GameRecord) => solvablePlayed + lines.filter((line) => line.solvable).length
