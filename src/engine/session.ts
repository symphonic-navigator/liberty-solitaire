import { applySteps, invertSteps, type Move, type Step, type Table } from './table'

interface Played {
  readonly move: Move
  readonly steps: readonly Step[]
}

/** A game in progress. `at` says how many of the played moves are in effect; the rest can be redone. */
export interface Session {
  readonly table: Table
  readonly played: readonly Played[]
  readonly at: number
}

export const begin = (table: Table): Session => ({ table, played: [], at: 0 })
export const canUndo = (s: Session) => s.at > 0
export const canRedo = (s: Session) => s.at < s.played.length

export const play = (s: Session, move: Move, steps: readonly Step[]): Session => ({
  table: applySteps(s.table, steps),
  played: [...s.played.slice(0, s.at), { move, steps }],
  at: s.at + 1,
})

export function undo(s: Session): Session {
  const last = s.played[s.at - 1]
  return last ? { ...s, table: applySteps(s.table, invertSteps(last.steps)), at: s.at - 1 } : s
}

export function redo(s: Session): Session {
  const next = s.played[s.at]
  return next ? { ...s, table: applySteps(s.table, next.steps), at: s.at + 1 } : s
}
