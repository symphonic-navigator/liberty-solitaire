import { LEVELS, type Level } from '../deals/list'
import type { GameId } from '../games/kind'
import type { Goal } from './goals'

/** In the order that the files know. Only ever add to the end. */
export const GOAL_KINDS = ['win', 'moves', 'part'] as const
/** As in the files: which deal of its own thousand, the mode, the level, the goal and its number. */
export type Entry = readonly number[]

export const DEALS_PER_ENTRY = 1000
/** Far from the deals of the normal lists, so that a challenge never takes away one with points. */
export const dealOf = (index: number, k: number) => 10_000_001 + index * DEALS_PER_ENTRY + k

export interface Challenge {
  readonly game: GameId
  readonly deal: number
  readonly mode: number
  readonly level: Level
  readonly goal: Goal
}

export function readEntry(game: GameId, index: number, [k, mode, level, goal, n]: Entry): Challenge {
  const kind = GOAL_KINDS[goal!]!
  return {
    game, deal: dealOf(index, k!), mode: mode!, level: LEVELS[level!]!,
    goal: kind === 'win' ? { kind } : kind === 'moves' ? { kind, most: n! } : { kind, n: n! },
  }
}
