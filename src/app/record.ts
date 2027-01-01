import type { Draw } from '../rules/klondike/rules'
import type { Level } from './deals'

export interface Win {
  readonly deal: number
  readonly draw: Draw
  /** Milliseconds since 1970. */
  readonly at: number
  /** Missing in wins from before there were levels, until they are rated. */
  readonly level?: Level
  /** Won under "solvable deals only", so without points. */
  readonly solvable?: boolean
}

/** What is kept across games. The score is never stored, only worked out. */
export interface GameRecord {
  /** Without the games under "solvable deals only", which are counted apart. */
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
export const pointsFor = (draw: Draw, level: Level = 'easy') => POINTS[level] * (draw === 3 ? 2 : 1)

const key = (w: Pick<Win, 'deal' | 'draw'>) => `${w.draw}:${w.deal}`
const worth = (wins: readonly Win[]) =>
  [...new Map(wins.map((w) => [key(w), pointsFor(w.draw, w.level)])).values()].reduce((a, b) => a + b, 0)

/** The same deal with the same draw mode counts once. */
export const scoreOf = (wins: readonly Win[]) => worth(wins.filter((w) => !w.solvable))

/** The wins under "solvable deals only", and what they would have brought. */
export function solvableOf(wins: readonly Win[]) {
  const own = wins.filter((w) => w.solvable)
  return { won: own.length, worth: worth(own) }
}
