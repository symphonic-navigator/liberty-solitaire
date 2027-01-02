import { randomSource, shuffle } from '../../engine/random'
import { applySteps, type Card, type House, type Move, type Step, type Table } from '../../engine/table'
import type { RulePackage } from '../../engine/rules'

const HOUSES: readonly House[] = ['sun', 'comet', 'moon', 'star']
/** How far each card of a row lies from the left, in cards. */
const ROWS: readonly (readonly number[])[] = [
  [1.5, 4.5, 7.5],
  [1, 2, 4, 5, 7, 8],
  Array.from({ length: 9 }, (_, i) => i + 0.5),
  Array.from({ length: 10 }, (_, i) => i),
]
/** From the tips down, each row from left to right. Every card is a pile of its own. */
export const SEATS: readonly { readonly row: number; readonly x: number }[] = ROWS.flatMap((row, i) => row.map((x) => ({ row: i, x })))
export const PEAKS: readonly string[] = SEATS.map((_, i) => `peak${i + 1}`)
export const TIPS = 3
/** The two cards that lie on each card. */
export const COVERS: readonly (readonly number[])[] = SEATS.map(({ row, x }) =>
  SEATS.flatMap((other, j) => (other.row === row + 1 && Math.abs(other.x - x) === 0.5 ? [j] : [])))

const PILES = [...PEAKS, 'stock', 'waste']
const DEALT_OPEN = ROWS.length - 1

/** One higher or one lower. The Architect and the 1 are neighbors. */
export const fits = (a: number, b: number) => Math.abs(a - b) === 1 || Math.abs(a - b) === 12

export const isFree = (table: Table, i: number) => table[PEAKS[i]!]!.length > 0 && COVERS[i]!.every((j) => !table[PEAKS[j]!]!.length)

function steps(table: Table, { from, to, count }: Move): Step[] | null {
  if (to !== 'waste' || count !== 1) return null
  if (from === 'stock') return table.stock!.length ? [{ kind: 'move', from, to, count, turn: 'up' }] : null
  const i = PEAKS.indexOf(from)
  if (i < 0 || !isFree(table, i) || !fits(table[from]![0]!.value, table.waste!.at(-1)!.value)) return null
  const after = applySteps(table, [{ kind: 'move', from, to, count }])
  const turned = PEAKS.filter((pile, j) => COVERS[j]!.includes(i) && isFree(after, j) && !table[pile]![0]!.faceUp)
  return [{ kind: 'move', from, to, count }, ...turned.map((pile): Step => ({ kind: 'turn', pile, face: 'up' }))]
}

const stockMove = (table: Table): Move | null => (table.stock!.length ? { from: 'stock', to: 'waste', count: 1 } : null)
const legalMoves = (table: Table): Move[] =>
  ['stock', ...PEAKS].map((from) => ({ from, to: 'waste', count: 1 })).filter((move) => steps(table, move))
const isWon = (table: Table) => PEAKS.every((pile) => !table[pile]!.length)

/** Takes what fits, and otherwise draws. Returns the moves if that wins and there never was a choice. */
function resolve(start: Table): Move[] | null {
  if (isWon(start)) return null
  const moves: Move[] = []
  let table = start
  while (!isWon(table)) {
    const takes = legalMoves(table).filter(({ from }) => from !== 'stock')
    const move = takes[0] ?? stockMove(table)
    if (takes.length > 1 || !move) return null
    table = applySteps(table, steps(table, move)!)
    moves.push(move)
  }
  return moves
}

export const tripeaks = {
  id: 'tripeaks',
  version: 1,
  piles: PILES,
  /** The number of a card is its place in the deal, so that those from the tips are always 0, 1 and 2. */
  deal(seed): Table {
    const deck = HOUSES.flatMap((house) => Array.from({ length: 13 }, (_, i) => ({ house, value: i + 1 })))
    const cards = shuffle(deck, randomSource(seed)).map((card, id): Card => ({ ...card, id, faceUp: id < SEATS.length ? SEATS[id]!.row === DEALT_OPEN : id === SEATS.length }))
    return {
      ...Object.fromEntries(PEAKS.map((pile, i) => [pile, [cards[i]!]])),
      waste: [cards[SEATS.length]!],
      stock: cards.slice(SEATS.length + 1).reverse(),
    }
  },
  steps,
  legalMoves,
  isWon,
  stockMove,
  resolve,
} satisfies RulePackage<unknown> & Record<string, unknown>
