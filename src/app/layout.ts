import type { Table } from '../engine/table'
import type { Board } from './games/kind'
import type { View } from './view'

// All measures are in card widths.
const HEIGHT = 1.5
const TOP = 0.08
/** How far each further deal in the stock sticks out. */
const DEAL_LEFT = 0.07

interface Measures {
  readonly gap: number
  readonly margin: number
  readonly betweenRows: number
  readonly fan: number
  /** What shows of a covered card: as we like it, and the least that still shows value and house. */
  readonly up: { readonly wide: number; readonly tight: number }
  readonly down: { readonly wide: number; readonly tight: number }
  /** What must show of the last card of a very long column. */
  readonly last: number
  /** The height of a card's header, where a card is 200 wide. */
  readonly header: number
}
const MEASURES: Readonly<Record<View, Measures>> = {
  table: { gap: 0.16, margin: 0.25, betweenRows: 0.22, fan: 0.36, up: { wide: 0.26, tight: 0.19 }, down: { wide: 0.1, tight: 0.035 }, last: HEIGHT + 0.08, header: 47 },
  // Width is scarce, height is not.
  upright: { gap: 0.05, margin: 0.06, betweenRows: 0.14, fan: 0.42, up: { wide: 0.6, tight: 0.41 }, down: { wide: 0.16, tight: 0.035 }, last: HEIGHT + 0.08, header: 82 },
  // Height is scarce. A column hardly ever gets so long that its last card runs out of the picture.
  sideways: { gap: 0.04, margin: 0.04, betweenRows: 0.1, fan: 0.36, up: { wide: 0.36, tight: 0.31 }, down: { wide: 0.08, tight: 0.035 }, last: 0.42, header: 64 },
}
const WIDEST = 210
/** How far apart the rows of a pyramid are: the least, for which the cards are sized, and as we like it where height is left. */
const STEP = { tight: 0.56, wide: 0.95 }

export interface Place {
  readonly x: number
  readonly y: number
  readonly z: number
}
export interface Layout {
  readonly cardWidth: number
  readonly cardHeight: number
  /** Between two columns. */
  readonly gap: number
  readonly header: number
  readonly cards: ReadonlyMap<number, Place>
  readonly piles: Readonly<Record<string, { readonly x: number; readonly y: number }>>
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** Where everything lies. The cards are as large as the longest possible column allows. */
export function layOut({ across, columns, upper, fanned, fans = 3, stockBy, stockToLeft, seats }: Board, table: Table, width: number, height: number, view: View = 'table'): Layout {
  const { gap, margin, betweenRows, fan, up: UP, down: DOWN, last, header } = MEASURES[view]
  const side = across + (across - 1) * gap
  // Six cards face down and a run from Architect to 1 on top. Anything longer moves closer together.
  const seated = Object.values(seats ?? {})
  /** Everything above the lower edge of this seat, if rows are this far apart. */
  const depth = (step: number) => Math.max(...seated.map(({ steps, below = 0 }) => TOP + steps * step + below * (HEIGHT + betweenRows) + HEIGHT + 0.08))
  const downwards = seats ? depth(STEP.tight) : TOP + HEIGHT + betweenRows + (6 * DOWN.tight + 12 * UP.tight) + last
  const w = Math.min(width / (side + 2 * margin), height / downwards, WIDEST)
  const left = (width - side * w) / 2
  const at = (slot: number) => left + slot * (1 + gap) * w
  const top = TOP * w
  const below = top + (HEIGHT + betweenRows) * w
  const piles: Record<string, { x: number; y: number }> = {}
  for (const [pile, slot] of Object.entries(upper)) piles[pile] = { x: at(slot), y: top }
  if (seats) {
    const most = Math.max(...seated.map(({ steps }) => steps))
    const step = Math.min(STEP.wide, (height / w - depth(0)) / most)
    for (const [pile, { x, steps, below = 0 }] of Object.entries(seats)) piles[pile] = { x: at(x), y: top + (steps * step + below * (HEIGHT + betweenRows)) * w }
  } else columns.forEach((column, i) => (piles[column] = { x: at(i), y: below }))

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
    const space = (height - below) / w
    const room = space - 0.08 - HEIGHT
    const k = wide <= room || wide === tight ? 1 : Math.max(0, (room - tight) / (wide - tight))
    const squeeze = Math.min(1, Math.max(0, space - last) / (tight || 1))
    let strip = 0
    content.forEach((card, i) => {
      const aside = pile === fanned ? Math.max(0, i - Math.max(0, content.length - fans)) * fan
        : pile === 'stock' && stockBy ? Math.floor(i / stockBy) * DEAL_LEFT * (stockToLeft ? -1 : 1) : 0
      cards.set(card.id, { x: x + aside * w, y: y + strip * w, z: z++ })
      const { wide, tight } = card.faceUp ? UP : DOWN
      if (isColumn) strip += mix(tight, wide, k) * squeeze
    })
  }
  return { cardWidth: w, cardHeight: w * HEIGHT, gap: gap * w, header, cards, piles }
}
