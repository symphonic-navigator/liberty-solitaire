import type { Table } from '../../engine/table'
import type { Kind } from '../games/kind'

/** What a challenge asks for. What the number of a part stands for is up to each game. */
export type Goal =
  | { readonly kind: 'win' }
  | { readonly kind: 'moves'; readonly most: number }
  | { readonly kind: 'part'; readonly n: number }

export interface Progress {
  readonly done: number
  readonly all: number
  readonly reached: boolean
  /** More moves than allowed. Undo brings them back. */
  readonly over: boolean
}

/** `moves`: those in effect, without the ones taken back. */
export function progressOf(kind: Kind, goal: Goal, table: Table, moves: number): Progress {
  if (goal.kind === 'part') {
    const { done, all } = kind.part(table, goal.n)
    return { done: Math.min(done, all), all, reached: done >= all, over: false }
  }
  const won = kind.isWon(table)
  if (goal.kind === 'win') return { done: won ? 1 : 0, all: 1, reached: won, over: false }
  return { done: moves, all: goal.most, reached: won && moves <= goal.most, over: moves > goal.most }
}
