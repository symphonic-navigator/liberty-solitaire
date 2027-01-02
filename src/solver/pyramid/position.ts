import type { Move, Table } from '../../engine/table'
import { COVERS, GONE, PYRAMID, SUM, turnsLeft } from '../../rules/pyramid/rules'

/** What never changes during a search: the values of the pyramid, and of stock and waste in the order in which they are drawn. */
export interface Cards {
  readonly pyramid: readonly number[]
  readonly row: readonly number[]
}
/** Cleared cards are bits: one number for the pyramid, one for the row. */
export interface Position {
  readonly pyramid: number
  readonly row: number
  /** So many cards of the row are drawn. */
  readonly drawn: number
  /** How often the stock can still be turned over. */
  readonly left: number
}
/** Cards to clear, as bits, and the move that does it. Without a move: draw. */
export interface Take { readonly pyramid: number; readonly row: number; readonly from: string; readonly to: string }

export const ALL = 2 ** PYRAMID.length - 1
const on = COVERS.map((covers) => covers.reduce((bits, j) => bits | (1 << j), 0))
/** All cards above each card or below it, directly or not. They can never pair with it. */
const related = (() => {
  const above = COVERS.map(() => 0)
  for (let i = COVERS.length - 1; i >= 0; i--) above[i] = COVERS[i]!.reduce((bits, j) => bits | (1 << j) | above[j]!, 0)
  return above.map((bits, i) => above.reduce((all, other, j) => (other & (1 << i) ? all | (1 << j) : all), bits))
})()

export const cardsOf = (table: Table): Cards => ({
  pyramid: PYRAMID.map((pile) => table[pile]![0]?.value ?? 0),
  row: [...table.waste!, ...table.stock!.toReversed()].map((card) => card.value),
})
export const positionOf = (table: Table): Position => ({
  pyramid: PYRAMID.reduce((bits, pile, i) => (table[pile]!.length ? bits : bits | (1 << i)), 0),
  row: 0, drawn: table.waste!.length, left: turnsLeft(table),
})

export const isFree = (pyramid: number, i: number) => !(pyramid & (1 << i)) && !(on[i]! & ~pyramid)

/** Which drawn card lies on top once these are cleared, or -1. */
function top(row: number, drawn: number): number {
  let at = drawn - 1
  while (at >= 0 && row & (1 << at)) at--
  return at
}

/** Everything that can be cleared now. An Architect comes first. */
export function takesFrom({ pyramid: values, row: cards }: Cards, { pyramid, row, drawn }: Position): Take[] {
  const out: Take[] = []
  const free: number[] = []
  for (let i = 0; i < values.length; i++) if (isFree(pyramid, i)) free.push(i)
  const first = top(row, drawn)
  const second = first < 0 ? -1 : top(row, first)
  for (const i of free) if (values[i] === SUM) out.push({ pyramid: 1 << i, row: 0, from: PYRAMID[i]!, to: GONE })
  if (first >= 0 && cards[first] === SUM) out.push({ pyramid: 0, row: 1 << first, from: 'waste', to: GONE })
  free.forEach((i, at) => {
    for (const j of free.slice(at + 1)) {
      if (values[i]! + values[j]! === SUM) out.push({ pyramid: (1 << i) | (1 << j), row: 0, from: PYRAMID[i]!, to: PYRAMID[j]! })
    }
  })
  if (first >= 0) for (const i of free) if (values[i]! + cards[first]! === SUM) out.push({ pyramid: 1 << i, row: 1 << first, from: 'waste', to: PYRAMID[i]! })
  if (second >= 0 && cards[first]! + cards[second]! === SUM) out.push({ pyramid: 0, row: (1 << first) | (1 << second), from: 'waste', to: 'waste' })
  return out
}

export const take = (at: Position, { pyramid, row }: Take): Position => ({ ...at, pyramid: at.pyramid | pyramid, row: at.row | row })

/** Turns the next card, or the stock over and then the next card. Null at the very end. */
export function draw({ row: cards }: Cards, at: Position): { at: Position; turned: boolean } | null {
  for (let drawn = at.drawn; drawn < cards.length; drawn++) if (!(at.row & (1 << drawn))) return { at: { ...at, drawn: drawn + 1 }, turned: false }
  if (!at.left) return null
  for (let drawn = 0; drawn < cards.length; drawn++) if (!(at.row & (1 << drawn))) return { at: { ...at, drawn: drawn + 1, left: at.left - 1 }, turned: true }
  return null
}

/** Whether some card of the pyramid has no partner any more: all are cleared, or lie above or below it. Uses no order of the stock. */
export function isDead({ pyramid: values, row: cards }: Cards, pyramid: number, row: number): boolean {
  /** Bits of the cards that are left, by value. */
  const inPyramid = Array.from({ length: SUM + 1 }, () => 0)
  const inRow = Array.from({ length: SUM + 1 }, () => false)
  for (let i = 0; i < values.length; i++) if (!(pyramid & (1 << i))) inPyramid[values[i]!]! |= 1 << i
  for (let i = 0; i < cards.length; i++) if (!(row & (1 << i))) inRow[cards[i]!] = true
  for (let i = 0; i < values.length; i++) {
    if (pyramid & (1 << i) || values[i] === SUM) continue
    const partner = SUM - values[i]!
    if (!inRow[partner] && !(inPyramid[partner]! & ~related[i]!)) return true
  }
  return false
}

export const asMove = ({ from, to }: Take): Move => ({ from, to, count: 1 })
