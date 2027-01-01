import type { Draw } from '../rules/klondike/rules'

export interface Win {
  readonly deal: number
  readonly draw: Draw
  /** Milliseconds since 1970. */
  readonly at: number
}

/** What is kept across games. The score is never stored, only worked out, so that wins can be rated later. */
export interface GameRecord {
  readonly played: number
  readonly won: number
  readonly wins: readonly Win[]
}

export const EMPTY_RECORD: GameRecord = { played: 0, won: 0, wins: [] }

/** The lowest values there will ever be: difficulty ratings may only add to them. */
export const pointsFor = (draw: Draw) => (draw === 3 ? 2000 : 1000)

const key = (w: Pick<Win, 'deal' | 'draw'>) => `${w.draw}:${w.deal}`

/** The same deal with the same draw mode counts once. */
export const scoreOf = (wins: readonly Win[]) =>
  [...new Map(wins.map((w) => [key(w), pointsFor(w.draw)])).values()].reduce((a, b) => a + b, 0)
