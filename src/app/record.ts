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

/** What is kept of one game across its deals. The score is never stored, only worked out. */
export interface GameRecord {
  /** Without the deals under "solvable deals only", which are counted apart. */
  readonly played: number
  readonly won: number
  readonly solvablePlayed: number
  readonly wins: readonly Win[]
  /** Deals that were begun. They don't come again until a level has run out. */
  readonly seen: readonly number[]
}

export const EMPTY_RECORD: GameRecord = { played: 0, won: 0, solvablePlayed: 0, wins: [], seen: [] }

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
