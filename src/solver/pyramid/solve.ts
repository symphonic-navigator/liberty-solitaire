import { applySteps, type Move, type Table } from '../../engine/table'
import { GONE, pyramid as rules, TURNOVERS, turnsLeft } from '../../rules/pyramid/rules'
import { ALL, asMove, cardsOf, draw, isDead, positionOf, take, takesFrom, type Position, type Take } from './position'

export type Solution = { readonly answer: 'yes'; readonly moves: Move[] } | { readonly answer: 'no' | 'unknown' }
interface Node { readonly at: Position; readonly step: Take | 'draw' | null; readonly before: Node | null }

/**
 * Looks for a win, knowing every card. Two shortcuts: an Architect goes at once, because that only ever frees cards,
 * and nobody goes on once some card has no partner left. In portions: it yields now and then, so that the page can breathe.
 */
export function* searchWin(table: Table, limit: number): Generator<void, Solution> {
  const cards = cardsOf(table)
  const open: Node[] = [{ at: positionOf(table), step: null, before: null }]
  // One set for each place in the row and each pass: so the rest fits into one number.
  const seen = new Map<number, Set<number>>()
  let looked = 0
  for (let node = open.pop(); node; node = open.pop()) {
    const { at } = node
    if (at.pyramid === ALL) return { answer: 'yes', moves: asMoves(table, node) }
    const where = at.left * 32 + at.drawn
    let known = seen.get(where)
    if (!known) seen.set(where, (known = new Set()))
    const name = at.pyramid * 2 ** 24 + at.row
    if (known.has(name)) continue
    known.add(name)
    if (looked >= limit) return { answer: 'unknown' }
    if (++looked % 500 === 0) yield
    if (isDead(cards, at.pyramid, at.row)) continue
    const takes = takesFrom(cards, at)
    const alone = takes[0]
    if (alone && isArchitect(alone)) {
      open.push({ at: take(at, alone), step: alone, before: node })
      continue
    }
    // The last one is looked at first: cards are taken while there are any.
    const next = draw(cards, at)
    if (next) open.push({ at: next.at, step: 'draw', before: node })
    for (const step of takes.reverse()) open.push({ at: take(at, step), step, before: node })
  }
  return { answer: 'no' }
}
const isArchitect = ({ to }: Take) => to === GONE

/** The way to a position as moves of the game. The rules check every one of them. */
function asMoves(start: Table, end: Node): Move[] {
  const path: (Take | 'draw')[] = []
  for (let node: Node | null = end; node?.step; node = node.before) path.push(node.step)
  const moves: Move[] = []
  let table = start
  const play = (move: Move | null) => {
    const steps = move && rules.steps(table, move)
    if (!steps) throw new Error(`The solver made an illegal move from ${move?.from} to ${move?.to}`)
    table = applySteps(table, steps)
    moves.push(move)
  }
  for (const step of path.reverse()) {
    if (step !== 'draw') play(asMove(step))
    else {
      if (!table.stock!.length) play(rules.stockMove(table))
      play(rules.stockMove(table))
    }
  }
  return moves
}

/** The whole search in one go. */
export function solve(table: Table, limit: number): Solution {
  const search = searchWin(table, limit)
  for (;;) {
    const step = search.next()
    if (step.done) return step.value
  }
}

/** From the second pass on, or once the stock is through, the player has seen every card. */
export const isKnown = (table: Table) => turnsLeft(table) < TURNOVERS || !table.stock!.length

/** "no" is proved, and with nothing that the player can't know: on the first pass only by the cards that have no partner left. */
export function* searchWayOn(table: Table, limit: number): Generator<void, Solution> {
  if (isKnown(table)) return yield* searchWin(table, limit)
  return { answer: isDead(cardsOf(table), positionOf(table).pyramid, 0) ? 'no' : 'unknown' }
}
