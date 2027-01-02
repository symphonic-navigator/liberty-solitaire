import { randomSource, shuffle } from '../../engine/random'
import { applySteps, type Card, type House, type Move, type Step, type Table } from '../../engine/table'
import type { RulePackage } from '../../engine/rules'

const HOUSES: readonly House[] = ['sun', 'comet', 'moon', 'star']
export const ROWS = 7
/** What two cards have to add up to. The Architect is worth that alone. */
export const SUM = 13

/** From the tip down, each row from left to right. Every card is a pile of its own. */
export const SEATS: readonly { readonly row: number; readonly place: number }[] =
  Array.from({ length: ROWS }, (_, row) => Array.from({ length: row + 1 }, (_, place) => ({ row, place }))).flat()
export const PYRAMID: readonly string[] = SEATS.map((_, i) => `pyramid${i + 1}`)
/** The two cards that lie on each card. */
export const COVERS: readonly (readonly number[])[] = SEATS.map(({ row }, i) => (row < ROWS - 1 ? [i + row + 1, i + row + 2] : []))

/** Where cleared cards go. */
export const GONE = 'gone'
/** Two cards that nobody sees count how often the stock can still be turned over. So undo brings that back as well. */
const PASSES = 'passes'
const PAST = 'past'
export const TURNOVERS = 2
const PILES = ['stock', 'waste', ...PYRAMID, GONE, PASSES, PAST]

export const turnsLeft = (table: Table) => table[PASSES]!.length

/** Whether nothing lies on this card. */
export function isFree(table: Table, pile: string): boolean {
  if (pile === 'waste') return table.waste!.length > 0
  const i = PYRAMID.indexOf(pile)
  return i >= 0 && table[pile]!.length > 0 && COVERS[i]!.every((j) => !table[PYRAMID[j]!]!.length)
}

const clear = (from: string, count = 1): Step => ({ kind: 'move', from, to: GONE, count })

/** From "waste" to "waste": the top card pairs with the one right beneath it. */
function steps(table: Table, { from, to, count }: Move): Step[] | null {
  if (from === 'stock') {
    return to === 'waste' && count === 1 && table.stock!.length ? [{ kind: 'move', from, to, count, turn: 'up' }] : null
  }
  if (to === 'stock') {
    if (from !== 'waste' || table.stock!.length || !turnsLeft(table) || !count || count !== table.waste!.length) return null
    return [{ kind: 'move', from, to, count, reverse: true, turn: 'down' }, { kind: 'move', from: PASSES, to: PAST, count: 1 }]
  }
  if (count !== 1 || !isFree(table, from)) return null
  const { value } = table[from]!.at(-1)!
  if (to === GONE) return value === SUM ? [clear(from)] : null
  if (from === to) {
    const beneath = from === 'waste' && table.waste!.at(-2)
    return beneath && value + beneath.value === SUM ? [clear(from, 2)] : null
  }
  return isFree(table, to) && value + table[to]!.at(-1)!.value === SUM ? [clear(from), clear(to)] : null
}

/** Turns the next card of the stock, or the whole stock over. */
function stockMove(table: Table): Move | null {
  const move = table.stock!.length ? { from: 'stock', to: 'waste', count: 1 } : { from: 'waste', to: 'stock', count: table.waste!.length }
  return steps(table, move) && move
}

/** Every pair appears twice, once from each of its cards. */
function legalMoves(table: Table): Move[] {
  const out: Move[] = []
  const draw = stockMove(table)
  if (draw) out.push(draw)
  const free = ['waste', ...PYRAMID].filter((pile) => isFree(table, pile))
  for (const from of free) {
    for (const to of [GONE, ...free]) {
      const move = { from, to, count: 1 }
      if (steps(table, move)) out.push(move)
    }
  }
  return out
}

const isWon = (table: Table) => PYRAMID.every((pile) => !table[pile]!.length)

/** Takes what there is to take, and otherwise draws. Returns the moves if that wins and there never was a choice. */
function resolve(start: Table): Move[] | null {
  if (isWon(start)) return null
  const moves: Move[] = []
  let table = start
  while (!isWon(table)) {
    const takes = legalMoves(table).filter(({ from, to }) => from !== 'stock' && to !== 'stock')
    const alone = takes.find(({ to }) => to === GONE)
    // A pair is there from both of its sides, except for the two on the waste.
    const pairs = takes.reduce((sum, { from, to }) => sum + (from === to ? 2 : 1), 0) / 2
    if (!alone && pairs > 1) return null
    const move = alone ?? takes[0] ?? stockMove(table)
    if (!move) return null
    table = applySteps(table, steps(table, move)!)
    moves.push(move)
  }
  return moves
}

export const pyramid = {
  id: 'pyramid',
  version: 1,
  piles: PILES,
  /** The number of a card is its place in the deal, so that the one from the tip is always 0. */
  deal(seed): Table {
    const deck = HOUSES.flatMap((house) => Array.from({ length: 13 }, (_, i) => ({ house, value: i + 1 })))
    const cards = shuffle(deck, randomSource(seed)).map((card, id): Card => ({ ...card, id, faceUp: id < PYRAMID.length }))
    const counter = Array.from({ length: TURNOVERS }, (_, i): Card => ({ id: 52 + i, house: 'star', value: 1, faceUp: false }))
    const table: Record<string, Card[]> = Object.fromEntries(PILES.map((pile) => [pile, []]))
    PYRAMID.forEach((pile, i) => table[pile]!.push(cards[i]!))
    return { ...table, stock: cards.slice(PYRAMID.length).reverse(), [PASSES]: counter }
  },
  steps,
  legalMoves,
  isWon,
  stockMove,
  resolve,
} satisfies RulePackage<unknown> & Record<string, unknown>
