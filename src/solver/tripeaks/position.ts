import type { Table } from '../../engine/table'
import { COVERS, fits, PEAKS } from '../../rules/tripeaks/rules'

/** What never changes during a search: the values of the peaks, and of the stock in the order in which it is drawn. */
export interface Cards {
  readonly peaks: readonly number[]
  readonly stock: readonly number[]
}
export interface Position {
  /** Cleared cards, as bits. */
  readonly peaks: number
  readonly drawn: number
  /** The value on the waste. */
  readonly top: number
}
export const ALL = 2 ** PEAKS.length - 1
const on = COVERS.map((covers) => covers.reduce((bits, j) => bits | (1 << j), 0))

export const cardsOf = (table: Table): Cards => ({
  peaks: PEAKS.map((pile) => table[pile]![0]?.value ?? 0),
  stock: table.stock!.toReversed().map((card) => card.value),
})
export const positionOf = (table: Table): Position => ({
  peaks: PEAKS.reduce((bits, pile, i) => (table[pile]!.length ? bits : bits | (1 << i)), 0), drawn: 0, top: table.waste!.at(-1)!.value,
})
export const isFree = (peaks: number, i: number) => !(peaks & (1 << i)) && !(on[i]! & ~peaks)

/** The cards that fit now, by their place. */
export function takesFrom({ peaks: values }: Cards, { peaks, top }: Position): number[] {
  const out: number[] = []
  for (let i = 0; i < values.length; i++) if (isFree(peaks, i) && fits(values[i]!, top)) out.push(i)
  return out
}
export const take = ({ peaks: values }: Cards, at: Position, i: number): Position => ({ ...at, peaks: at.peaks | (1 << i), top: values[i]! })
export const draw = ({ stock }: Cards, at: Position): Position | null =>
  at.drawn < stock.length ? { ...at, drawn: at.drawn + 1, top: stock[at.drawn]! } : null
