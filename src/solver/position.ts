import type { Card, Table } from '../engine/table'
import { COLUMNS, HOUSES } from '../rules/klondike/rules'

// For searching, a card is a number from 0 to 51: house * 13 + value - 1. Sun and Comet are red, Moon and Star black.
export const valueOf = (card: number) => (card % 13) + 1
export const houseOf = (card: number) => Math.floor(card / 13)
export const isRed = (card: number) => card < 26
export const follows = (upper: number, lower: number) => isRed(upper) !== isRed(lower) && valueOf(upper) === valueOf(lower) - 1
/** Only an Architect goes on an empty column. */
export const fits = (card: number, column: readonly number[]) =>
  column.length ? follows(card, column[column.length - 1]!) : valueOf(card) === 13
export const numberOf = (card: Card) => HOUSES.indexOf(card.house) * 13 + card.value - 1

export interface Position {
  /** All cards of each column, lowest first. */
  readonly columns: readonly (readonly number[])[]
  /** How many cards of each column lie face down. */
  readonly covered: readonly number[]
  /** How many cards each house has at home. */
  readonly home: readonly number[]
  /** Waste and stock as one row, in the order in which they come up. */
  readonly row: readonly number[]
  /** How many cards of the row lie on the waste. */
  readonly drawn: number
}

export const positionOf = (table: Table): Position => ({
  columns: COLUMNS.map((column) => table[column]!.map(numberOf)),
  covered: COLUMNS.map((column) => table[column]!.filter((card) => !card.faceUp).length),
  home: HOUSES.map((house) => table[house]!.length),
  row: [...table.waste!, ...table.stock!.toReversed()].map(numberOf),
  drawn: table.waste!.length,
})

/** Which cards of the row can lie on top of the waste without playing any: counted from 1, over all passes. */
export function comingUp(length: number, drawn: number, draw: number): number[] {
  const out: number[] = []
  if (draw === 1) {
    for (let at = 1; at <= length; at++) out.push(at)
    return out
  }
  if (drawn) out.push(drawn)
  for (const start of [drawn, 0]) {
    for (let at = start; at < length; ) {
      at = Math.min(at + draw, length)
      if (!out.includes(at)) out.push(at)
    }
  }
  return out
}
