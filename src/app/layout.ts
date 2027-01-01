import type { Table } from '../engine/table'
import type { Board } from './games/kind'

// All measures are in card widths.
const HEIGHT = 1.5
const GAP = 0.16
const MARGIN = 0.25
const BETWEEN_ROWS = 0.22
const FAN = 0.36
/** What shows of a covered card: as we like it, and the least that still shows value and house. */
const UP = { wide: 0.26, tight: 0.19 }
const DOWN = { wide: 0.1, tight: 0.035 }
/** Six cards face down and a run from Architect to 1 on top. Anything longer moves closer together. */
const LONGEST = 6 * DOWN.tight + 12 * UP.tight + HEIGHT
/** How far each further deal in the stock sticks out. */
const DEAL_LEFT = 0.07
const DOWNWARDS = 0.08 + HEIGHT + BETWEEN_ROWS + LONGEST + 0.08
const WIDEST = 210

export interface Place {
  readonly x: number
  readonly y: number
  readonly z: number
}
export interface Layout {
  readonly cardWidth: number
  readonly cardHeight: number
  readonly cards: ReadonlyMap<number, Place>
  readonly piles: Readonly<Record<string, { readonly x: number; readonly y: number }>>
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** Where everything lies. The cards are as large as the longest possible column allows. */
export function layOut({ across, columns, upper, fanned, stockBy, stockToLeft }: Board, table: Table, width: number, height: number): Layout {
  const side = across + (across - 1) * GAP
  const w = Math.min(width / (side + 2 * MARGIN), height / DOWNWARDS, WIDEST)
  const left = (width - side * w) / 2
  const at = (slot: number) => left + slot * (1 + GAP) * w
  const top = 0.08 * w
  const below = top + (HEIGHT + BETWEEN_ROWS) * w
  const piles: Record<string, { x: number; y: number }> = {}
  for (const [pile, slot] of Object.entries(upper)) piles[pile] = { x: at(slot), y: top }
  columns.forEach((column, i) => (piles[column] = { x: at(i), y: below }))

  const cards = new Map<number, Place>()
  let z = 0
  for (const [pile, { x, y }] of Object.entries(piles)) {
    const content = table[pile]!
    const isColumn = columns.includes(pile)
    const covered = content.slice(0, -1)
    const ups = covered.filter((c) => c.faceUp).length
    const downs = covered.length - ups
    const wide = ups * UP.wide + downs * DOWN.wide
    const tight = ups * UP.tight + downs * DOWN.tight
    const room = (height - below) / w - 0.08 - HEIGHT
    const k = wide <= room || wide === tight ? 1 : Math.max(0, (room - tight) / (wide - tight))
    const squeeze = Math.min(1, Math.max(0, room) / (tight || 1))
    let strip = 0
    content.forEach((card, i) => {
      const aside = pile === fanned ? Math.max(0, i - Math.max(0, content.length - 3)) * FAN
        : pile === 'stock' && stockBy ? Math.floor(i / stockBy) * DEAL_LEFT * (stockToLeft ? -1 : 1) : 0
      cards.set(card.id, { x: x + aside * w, y: y + strip * w, z: z++ })
      const { wide, tight } = card.faceUp ? UP : DOWN
      if (isColumn) strip += mix(tight, wide, k) * squeeze
    })
  }
  return { cardWidth: w, cardHeight: w * HEIGHT, cards, piles }
}
