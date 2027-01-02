import type { Move, Table } from '../../engine/table'
import { PEAKS } from '../../rules/tripeaks/rules'
import { ALL, cardsOf, draw, isFree, positionOf, take, takesFrom, type Cards, type Position } from './position'

export type Solution = { readonly answer: 'yes'; readonly moves: Move[] } | { readonly answer: 'no' | 'unknown' }
/** `step`: the place of the card taken, or -1 for one from the stock. */
interface Node { readonly at: Position; readonly step: number; readonly before: Node | null }

export const moveOf = (step: number): Move => ({ from: step < 0 ? 'stock' : PEAKS[step]!, to: 'waste', count: 1 })

/** Tries everything, with no shortcuts. In portions: it yields now and then, so that the page can breathe. */
function* search(cards: Cards, start: Position, limit: number, isGoal: (at: Position) => boolean): Generator<void, Solution> {
  const open: Node[] = [{ at: start, step: -1, before: null }]
  const seen = new Set<number>()
  for (let node = open.pop(); node; node = open.pop()) {
    const { at } = node
    if (isGoal(at)) {
      const moves: Move[] = []
      for (let step = node; step.before; step = step.before) moves.push(moveOf(step.step))
      return { answer: 'yes', moves: moves.reverse() }
    }
    const name = (at.peaks * 32 + at.drawn) * 16 + at.top
    if (seen.has(name)) continue
    if (seen.size >= limit) return { answer: 'unknown' }
    seen.add(name)
    if (seen.size % 1000 === 0) yield
    // The last one is looked at first: cards are taken while any fits.
    const next = draw(cards, at)
    if (next) open.push({ at: next, step: -1, before: node })
    for (const i of takesFrom(cards, at).reverse()) open.push({ at: take(cards, at, i), step: i, before: node })
  }
  return { answer: 'no' }
}

/** Looks for a win, knowing every card. */
export const searchWin = (table: Table, limit: number) => search(cardsOf(table), positionOf(table), limit, (at) => at.peaks === ALL)

/** The whole search in one go. */
export function solve(table: Table, limit: number): Solution {
  const all = searchWin(table, limit)
  for (;;) {
    const step = all.next()
    if (step.done) return step.value
  }
}

/**
 * Nobody knows what the stock will bring, so nothing is lost while it holds cards. After that: can another card be turned over,
 * or, with every card face up, the game be won? The search ends where the first hidden card would turn over.
 */
export function* searchWayOn(table: Table, limit: number): Generator<void, Solution> {
  if (table.stock!.length) return { answer: 'unknown' }
  const hidden = PEAKS.flatMap((pile, i) => (table[pile]![0]?.faceUp === false ? [i] : []))
  return yield* search(cardsOf(table), positionOf(table), limit, (at) => (hidden.length ? hidden.some((i) => isFree(at.peaks, i)) : at.peaks === ALL))
}
