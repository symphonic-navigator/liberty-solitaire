import type { Card } from '../engine/table'
import type { Layout } from './layout'

/** px: how far beside a card a finger may land and still mean it. */
const REACH = 14

/** The cards of a pile that a finger at this height may have meant, the likeliest first. */
export function meant(cards: readonly Card[], layout: Layout, y: number): Card[] {
  const beside = cards.map((card, i) => {
    const from = layout.cards.get(card.id)!.y
    const next = cards[i + 1]
    const to = next ? layout.cards.get(next.id)!.y : from + layout.cardHeight
    return { card, off: Math.max(from - y, y - to, 0) }
  })
  return beside.filter(({ card, off }) => card.faceUp && off <= REACH).sort((a, b) => a.off - b.off).map(({ card }) => card)
}
