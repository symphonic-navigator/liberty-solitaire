import type { Move, Step, Table } from './table'

/** All that one variant of solitaire brings along. Everything else is shared. */
export interface RulePackage<Options> {
  readonly id: string
  /** Raised when old saves would play out differently. */
  readonly version: number
  readonly piles: readonly string[]
  deal(seed: number, options: Options): Table
  /** What the move does, or null if it is not allowed. */
  steps(table: Table, move: Move, options: Options): Step[] | null
  legalMoves(table: Table, options: Options): Move[]
  isWon(table: Table): boolean
}
