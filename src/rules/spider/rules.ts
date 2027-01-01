import { randomSource, shuffle } from '../../engine/random'
import type { RulePackage } from '../../engine/rules'
import { applySteps, type Card, type House, type Move, type Step, type Table } from '../../engine/table'

export type Houses = 1 | 2
export interface SpiderOptions {
  /** How many houses play. */
  readonly houses: Houses
}

export const COLUMNS: readonly string[] = Array.from({ length: 10 }, (_, i) => `column${i + 1}`)
export const TOWERS: readonly string[] = Array.from({ length: 8 }, (_, i) => `tower${i + 1}`)
const ARCHITECT = 13
/** The first columns get one card more. */
const DEALT = 54
/** One red and one black house for each deal, so that all four get their turn. */
const PAIRS: readonly (readonly [House, House])[] = [['sun', 'moon'], ['star', 'comet'], ['moon', 'comet'], ['sun', 'star']]

const isColumn = (pile: string) => COLUMNS.includes(pile)
/** The houses of a deal. */
export const housesOf = (seed: number, { houses }: SpiderOptions): readonly House[] => {
  const pair = PAIRS[seed % PAIRS.length]!
  return houses === 2 ? pair : [(['moon', 'sun', 'star', 'comet'] as const)[seed % 4]!]
}

/** How many cards on top of a column move together: face up, of one house, one lower each time. */
export function runOf(cards: readonly Card[]): number {
  let count = cards.at(-1)?.faceUp ? 1 : 0
  while (count && count < cards.length) {
    const upper = cards.at(-count)!
    const lower = cards.at(-count - 1)!
    if (!lower.faceUp || lower.house !== upper.house || lower.value !== upper.value + 1) break
    count++
  }
  return count
}

/** What happens by itself in a column: a full run leaves for its place, and a covered card turns over. */
function tidy(table: Table, column: string): { table: Table; steps: Step[] } {
  const steps: Step[] = []
  const go = (step: Step) => {
    steps.push(step)
    table = applySteps(table, [step])
  }
  if (table[column]!.at(-1)?.value === 1 && runOf(table[column]!) === ARCHITECT) {
    // Turned around, so that the Architect lies on top and the tower stands at its full height.
    go({ kind: 'move', from: column, to: TOWERS.find((tower) => !table[tower]!.length)!, count: ARCHITECT, reverse: true })
  }
  const top = table[column]!.at(-1)
  if (top && !top.faceUp) go({ kind: 'turn', pile: column, face: 'up' })
  return { table, steps }
}

/** The one thing a click on the stock can mean. Null while a column is empty that could be filled. */
function stockMove(table: Table): Move | null {
  if (!table.stock!.length) return null
  const cards = COLUMNS.reduce((sum, column) => sum + table[column]!.length, 0)
  if (cards >= COLUMNS.length && COLUMNS.some((column) => !table[column]!.length)) return null
  return { from: 'stock', to: COLUMNS[0]!, count: COLUMNS.length }
}

function steps(table: Table, { from, to, count }: Move): Step[] | null {
  const source = table[from]
  const target = table[to]
  if (!source || !target || from === to || !Number.isInteger(count) || count < 1 || count > source.length) return null
  const out: Step[] = []
  let after = table
  const settle = (column: string) => {
    const settled = tidy(after, column)
    after = settled.table
    out.push(...settled.steps)
  }
  const move = (step: Step) => {
    after = applySteps(after, [step])
    out.push(step)
  }
  if (from === 'stock') {
    const wanted = stockMove(table)
    if (to !== wanted?.to || count !== wanted.count) return null
    for (const column of COLUMNS) move({ kind: 'move', from, to: column, count: 1, turn: 'up' })
    for (const column of COLUMNS) settle(column)
    return out
  }
  if (!isColumn(from) || !isColumn(to) || count > runOf(source)) return null
  const top = target.at(-1)
  if (top && top.value !== source.at(-count)!.value + 1) return null
  move({ kind: 'move', from, to, count })
  settle(from)
  settle(to)
  return out
}

function legalMoves(table: Table): Move[] {
  const draw = stockMove(table)
  const out = draw ? [draw] : []
  for (const from of COLUMNS) {
    const cards = table[from]!
    for (let count = 1; count <= runOf(cards); count++) {
      const { value } = cards.at(-count)!
      for (const to of COLUMNS) {
        const top = table[to]!.at(-1)
        if (to !== from && (!top || top.value === value + 1)) out.push({ from, to, count })
      }
    }
  }
  return out
}

const isWon = (table: Table) => TOWERS.every((tower) => table[tower]!.length === ARCHITECT)

/**
 * Plays the position out with one fixed routine and no choices: a run goes on the only kind of card that makes it longer.
 * Returns the moves if that wins. Only when nothing is left in the stock and nothing is hidden.
 */
function resolve(start: Table): Move[] | null {
  if (isWon(start) || start.stock!.length || COLUMNS.some((column) => start[column]!.some((card) => !card.faceUp))) return null
  const moves: Move[] = []
  let table = start
  while (!isWon(table)) {
    const next = joining(table)
    if (!next) return null
    table = applySteps(table, steps(table, next)!)
    moves.push(next)
  }
  return moves
}
function joining(table: Table): Move | null {
  for (const from of COLUMNS) {
    const cards = table[from]!
    const count = runOf(cards)
    if (!count) continue
    const first = cards.at(-count)!
    for (const to of COLUMNS) {
      const top = table[to]!.at(-1)
      if (to !== from && top?.house === first.house && top.value === first.value + 1) return { from, to, count }
    }
  }
  return null
}

const PILES = ['stock', ...TOWERS, ...COLUMNS]

export const spider = {
  id: 'spider',
  version: 1,
  piles: PILES,
  deal(seed, options) {
    const houses = housesOf(seed, options)
    const deck = Array.from({ length: 8 * ARCHITECT }, (_, i): Card => ({
      id: i, house: houses[Math.floor(i / ARCHITECT) % houses.length]!, value: (i % ARCHITECT) + 1, faceUp: false,
    }))
    const cards = shuffle(deck, randomSource(seed))
    const table: Record<string, Card[]> = Object.fromEntries(PILES.map((pile) => [pile, []]))
    for (let i = 0; i < DEALT; i++) {
      table[COLUMNS[i % COLUMNS.length]!]!.push({ ...cards.pop()!, faceUp: i >= DEALT - COLUMNS.length })
    }
    table.stock = cards
    return table
  },
  steps,
  legalMoves,
  isWon,
  stockMove,
  resolve,
} satisfies RulePackage<SpiderOptions> & Record<string, unknown>
