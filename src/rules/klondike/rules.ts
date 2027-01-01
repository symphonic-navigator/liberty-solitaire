import { randomSource, shuffle } from '../../engine/random'
import type { RulePackage } from '../../engine/rules'
import type { Card, House, Move, Step, Table } from '../../engine/table'

export type Draw = 1 | 3
export interface KlondikeOptions {
  readonly draw: Draw
}

export const HOUSES: readonly House[] = ['sun', 'comet', 'moon', 'star']
export const COLUMNS = ['column1', 'column2', 'column3', 'column4', 'column5', 'column6', 'column7'] as const
const ARCHITECT = 13

export const isRed = (house: House) => house === 'sun' || house === 'comet'
const isColumn = (pile: string) => (COLUMNS as readonly string[]).includes(pile)
const isFoundation = (pile: string) => (HOUSES as readonly string[]).includes(pile)

const follows = (upper: Card, lower: Card) =>
  isRed(upper.house) !== isRed(lower.house) && upper.value === lower.value - 1

const isRun = (cards: readonly Card[]) =>
  cards.every((card, i) => card.faceUp && (i === 0 || follows(card, cards[i - 1]!)))

function fits(card: Card, to: string, target: readonly Card[]): boolean {
  const top = target.at(-1)
  if (isColumn(to)) return top ? top.faceUp && follows(card, top) : card.value === ARCHITECT
  if (isFoundation(to)) return card.house === to && card.value === target.length + 1
  return false
}

function steps(table: Table, { from, to, count }: Move, { draw }: KlondikeOptions): Step[] | null {
  const source = table[from]
  const target = table[to]
  if (!source || !target || from === to || !Number.isInteger(count) || count < 1 || count > source.length) return null

  if (from === 'stock') {
    if (to !== 'waste' || count !== Math.min(draw, source.length)) return null
    return [{ kind: 'move', from, to, count, reverse: true, turn: 'up' }]
  }
  if (to === 'stock') {
    if (from !== 'waste' || target.length || count !== source.length) return null
    return [{ kind: 'move', from, to, count, reverse: true, turn: 'down' }]
  }

  const cards = source.slice(-count)
  if (count > 1 && !(isColumn(from) && isColumn(to))) return null
  if (!isRun(cards) || !fits(cards[0]!, to, target)) return null
  const out: Step[] = [{ kind: 'move', from, to, count }]
  // Nothing is decided here, so the game does it.
  const freed = source.at(-count - 1)
  if (isColumn(from) && freed && !freed.faceUp) out.push({ kind: 'turn', pile: from, face: 'up' })
  return out
}

/** The one thing a click on the stock can mean. */
function drawMove(table: Table, { draw }: KlondikeOptions): Move | null {
  const stock = table.stock!.length
  const waste = table.waste!.length
  if (stock) return { from: 'stock', to: 'waste', count: Math.min(draw, stock) }
  return waste ? { from: 'waste', to: 'stock', count: waste } : null
}

/** The move that brings the top card of a pile to its foundation. */
function homeMove(table: Table, from: string, options: KlondikeOptions): Move | null {
  const top = table[from]?.at(-1)
  if (!top || isFoundation(from)) return null
  const move = { from, to: top.house, count: 1 }
  return steps(table, move, options) && move
}

function legalMoves(table: Table, options: KlondikeOptions): Move[] {
  const out: Move[] = []
  const draw = drawMove(table, options)
  if (draw) out.push(draw)
  for (const from of ['waste', ...HOUSES, ...COLUMNS]) {
    for (let count = 1; count <= table[from]!.length; count++) {
      for (const to of [...HOUSES, ...COLUMNS]) {
        const move = { from, to, count }
        if (steps(table, move, options)) out.push(move)
      }
      if (!isColumn(from)) break
    }
  }
  return out
}

const PILES = ['stock', 'waste', ...HOUSES, ...COLUMNS]

export const klondike: RulePackage<KlondikeOptions> & {
  drawMove: typeof drawMove
  homeMove: typeof homeMove
} = {
  id: 'klondike',
  version: 1,
  piles: PILES,
  deal(seed) {
    const deck = HOUSES.flatMap((house, h) =>
      Array.from({ length: ARCHITECT }, (_, i): Card => ({ id: h * ARCHITECT + i, house, value: i + 1, faceUp: false })),
    )
    const cards = shuffle(deck, randomSource(seed))
    const table: Record<string, Card[]> = Object.fromEntries(PILES.map((pile) => [pile, []]))
    for (let row = 0; row < COLUMNS.length; row++) {
      for (let column = row; column < COLUMNS.length; column++) {
        table[COLUMNS[column]!]!.push({ ...cards.pop()!, faceUp: column === row })
      }
    }
    table.stock = cards
    return table
  },
  steps,
  legalMoves,
  isWon: (table) => HOUSES.every((house) => table[house]!.length === ARCHITECT),
  drawMove,
  homeMove,
}
