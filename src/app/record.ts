import type { Level } from './deals/list'
import type { Kind } from './games/kind'

export interface Win {
  readonly deal: number
  readonly mode: number
  /** Milliseconds since 1970. */
  readonly at: number
  /** Missing in wins from before there were levels, until they are rated. */
  readonly level?: Level
  /** Won under "solvable deals only", so without points. */
  readonly solvable?: boolean
}

/** One finished game, won or given up. Everything on the statistics page is worked out from these. */
export interface Line {
  readonly deal: number
  readonly mode: number
  readonly level: Level
  /** Milliseconds since 1970. */
  readonly at: number
  readonly won: boolean
  /** Whether the deal could have been won, as far as anybody knows. */
  readonly winnable: 'yes' | 'no' | 'unknown'
  /** Milliseconds played. */
  readonly time: number
  /** Without those that were taken back. */
  readonly moves: number
  /** Played under "solvable deals only", so counted apart. */
  readonly solvable?: boolean
}

/** What is kept of one game across its deals. Score and statistics are never stored, only worked out. */
export interface GameRecord {
  /** Only the games from before there were lines. Nobody knows their level, time or moves. */
  readonly played: number
  readonly won: number
  readonly solvablePlayed: number
  readonly lines: readonly Line[]
  /** When the player began to count anew, or 0. */
  readonly since: number
  readonly wins: readonly Win[]
  /** Deals that were begun. They don't come again until a level has run out. */
  readonly seen: readonly number[]
}

export const EMPTY_RECORD: GameRecord = { played: 0, won: 0, solvablePlayed: 0, lines: [], since: 0, wins: [], seen: [] }

const POINTS = { easy: 1000, medium: 1500, hard: 2500 }
/** All deals of a level give the same: a value for each deal would tell whether it can be won. */
export const pointsFor = (kind: Kind, mode: number, level: Level = 'easy') => POINTS[level] * kind.factor(mode)

const key = (w: Pick<Win, 'deal' | 'mode'>) => `${w.mode}:${w.deal}`
const worth = (kind: Kind, wins: readonly Win[]) =>
  [...new Map(wins.map((w) => [key(w), pointsFor(kind, w.mode, w.level)])).values()].reduce((a, b) => a + b, 0)

/** The same deal in the same mode counts once. */
export const scoreOf = (kind: Kind, wins: readonly Win[]) => worth(kind, wins.filter((w) => !w.solvable))

/** The wins under "solvable deals only", and what they would have brought. */
export function solvableOf(kind: Kind, wins: readonly Win[]) {
  const own = wins.filter((w) => w.solvable)
  return { won: own.length, worth: worth(kind, own) }
}
