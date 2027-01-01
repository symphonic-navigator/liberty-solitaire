import { randomSource, shuffle } from '../../engine/random'
import { applySteps, type Card, type House, type Move, type Step, type Table } from '../../engine/table'
import type { RulePackage } from '../../engine/rules'

export const HOUSES: readonly House[] = ['sun', 'comet', 'moon', 'star']
export const COLUMNS: readonly string[] = Array.from({ length: 8 }, (_, i) => `column${i + 1}`)
export const CELLS: readonly string[] = Array.from({ length: 4 }, (_, i) => `cell${i + 1}`)
const ARCHITECT = 13

const isRed = (house: House) => house === 'sun' || house === 'comet'
const isColumn = (pile: string) => COLUMNS.includes(pile)
const isCell = (pile: string) => CELLS.includes(pile)
const isHome = (pile: string) => (HOUSES as readonly string[]).includes(pile)

const follows = (upper: Card, lower: Card) => isRed(upper.house) !== isRed(lower.house) && upper.value === lower.value - 1
const isRun = (cards: readonly Card[]) => cards.every((card, i) => i === 0 || follows(card, cards[i - 1]!))

/** How many cards can go together: as many as would fit one by one, by way of the empty cells and columns. */
function roomFor(table: Table, to: string): number {
  const empty = (piles: readonly string[]) => piles.filter((pile) => pile !== to && !table[pile]!.length).length
  return (empty(CELLS) + 1) * 2 ** empty(COLUMNS)
}

/** Whether these many cards from the top could go anywhere at all. */
function canLift(table: Table, pile: string, count: number): boolean {
  if (isHome(pile)) return false
  return count === 1 || (isColumn(pile) && count <= roomFor(table, '') && isRun(table[pile]!.slice(-count)))
}

function steps(table: Table, { from, to, count }: Move): Step[] | null {
  const source = table[from]
  const target = table[to]
  if (!source || !target || from === to || !Number.isInteger(count) || count < 1 || count > source.length) return null
  if (isHome(from) || (count > 1 && !(isColumn(from) && isColumn(to)))) return null
  const cards = source.slice(-count)
  const first = cards[0]!
  const top = target.at(-1)
  if (isCell(to) && top) return null
  if (isHome(to) && (first.house !== to || first.value !== target.length + 1)) return null
  if (isColumn(to) && ((top && !follows(first, top)) || !isRun(cards) || count > roomFor(table, to))) return null
  return [{ kind: 'move', from, to, count }]
}

/** The move that brings the top card of a pile to its foundation. */
function homeMove(table: Table, from: string): Move | null {
  const top = table[from]?.at(-1)
  if (!top || isHome(from)) return null
  const move = { from, to: top.house, count: 1 }
  return steps(table, move) && move
}

function legalMoves(table: Table): Move[] {
  const out: Move[] = []
  for (const from of [...CELLS, ...COLUMNS]) {
    for (let count = 1; count <= table[from]!.length && canLift(table, from, count); count++) {
      for (const to of count > 1 ? COLUMNS : [...HOUSES, ...COLUMNS, ...CELLS]) {
        const move = { from, to, count }
        if (steps(table, move)) out.push(move)
      }
    }
  }
  return out
}

const isWon = (table: Table) => HOUSES.every((house) => table[house]!.length === ARCHITECT)

/** Sends cards home one after another. Returns the moves if that alone wins, otherwise null. */
function resolve(start: Table): Move[] | null {
  if (isWon(start)) return null
  const moves: Move[] = []
  let table = start
  while (!isWon(table)) {
    let move: Move | null = null
    // The lowest first, so that the towers grow side by side.
    for (const pile of [...COLUMNS, ...CELLS]) {
      const next = homeMove(table, pile)
      if (next && (!move || table[next.to]!.length < table[move.to]!.length)) move = next
    }
    if (!move) return null
    table = applySteps(table, steps(table, move)!)
    moves.push(move)
  }
  return moves
}

const PILES = [...CELLS, ...HOUSES, ...COLUMNS]

export const freecell = {
  id: 'freecell',
  version: 1,
  piles: PILES,
  deal(seed) {
    const deck = HOUSES.flatMap((house, h) =>
      Array.from({ length: ARCHITECT }, (_, i): Card => ({ id: h * ARCHITECT + i, house, value: i + 1, faceUp: true })),
    )
    const table: Record<string, Card[]> = Object.fromEntries(PILES.map((pile) => [pile, []]))
    shuffle(deck, randomSource(seed)).forEach((card, i) => table[COLUMNS[i % COLUMNS.length]!]!.push(card))
    return table
  },
  steps,
  legalMoves,
  isWon,
  homeMove,
  canLift,
  resolve,
} satisfies RulePackage<unknown> & Record<string, unknown>
