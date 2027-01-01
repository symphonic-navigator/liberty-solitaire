import type { Card, House, Table } from '../../engine/table'
import { COLUMNS } from '../../rules/spider/rules'

// For searching, a card is a letter: 16 times its house, 0 or 1, plus its value. All cards of a name are alike.
const A = 64
export const valueOf = (letter: number) => (letter - A) & 15
const houseOf = (letter: number) => (letter - A) >> 4
/** The same house and one lower, so that both move together. */
export const joins = (upper: number, lower: number) => upper === lower - 1 && valueOf(lower) > 1 && houseOf(upper) === houseOf(lower)

export interface Position {
  /** The cards of each column, lowest first. */
  readonly columns: readonly string[]
  /** How many of them lie face down. */
  readonly covered: readonly number[]
  /** How many towers stand. */
  readonly towers: number
}
/** So many cards from one column to another, or a row from the stock. */
export type Step = { readonly from: number; readonly to: number; readonly count: number } | 'deal'

/** Names the cards of one game: each house gets a number when it is first seen. */
export function letters(): (card: Card) => string {
  const houses: House[] = []
  return ({ house, value }) => {
    let number = houses.indexOf(house)
    if (number < 0) number = houses.push(house) - 1
    return String.fromCharCode(A + 16 * number + value)
  }
}

export function positionOf(table: Table, letter: (card: Card) => string): Position {
  return {
    columns: COLUMNS.map((column) => table[column]!.map(letter).join('')),
    covered: COLUMNS.map((column) => table[column]!.filter((card) => !card.faceUp).length),
    towers: Object.entries(table).filter(([pile, cards]) => pile.startsWith('tower') && cards.length).length,
  }
}

/** Swapped columns make no difference. */
export const nameOf = ({ columns, covered }: Position) => columns.map((cards, i) => `${covered[i]}${cards}`).sort().join()

/** How many cards on top of a column move together. */
export function runOf(column: string, covered: number): number {
  let count = Math.min(1, column.length)
  while (column.length - count > covered && joins(column.charCodeAt(column.length - count), column.charCodeAt(column.length - count - 1))) count++
  return count
}

/** What happens by itself in a column: a full run leaves, and a covered card turns over. */
function settle(columns: string[], covered: number[], i: number): number {
  let column = columns[i]!
  let left = 0
  if (valueOf(column.charCodeAt(column.length - 1)) === 1 && runOf(column, covered[i]!) === 13) {
    column = columns[i] = column.slice(0, -13)
    left = 1
  }
  covered[i] = Math.min(covered[i]!, Math.max(0, column.length - 1))
  return left
}

export function after(at: Position, from: number, to: number, count: number): Position {
  const columns = [...at.columns]
  const covered = [...at.covered]
  const cards = columns[from]!
  columns[to] += cards.slice(-count)
  columns[from] = cards.slice(0, -count)
  const towers = at.towers + settle(columns, covered, from) + settle(columns, covered, to)
  return { columns, covered, towers }
}

/** One card on every column. */
export function dealt(at: Position, row: string): Position {
  const columns = at.columns.map((cards, i) => cards + row[i]!)
  const covered = [...at.covered]
  let { towers } = at
  for (let i = 0; i < columns.length; i++) towers += settle(columns, covered, i)
  return { columns, covered, towers }
}

/** Every move between columns. Empty columns are alike, and a whole column doesn't move to one. */
export function* movesFrom({ columns, covered }: Position): Generator<Exclude<Step, 'deal'>> {
  const empty = columns.indexOf('')
  for (let from = 0; from < columns.length; from++) {
    const column = columns[from]!
    const run = runOf(column, covered[from]!)
    for (let count = 1; count <= run; count++) {
      const value = valueOf(column.charCodeAt(column.length - count))
      for (let to = 0; to < columns.length; to++) {
        const target = columns[to]!
        if (to !== from && target && valueOf(target.charCodeAt(target.length - 1)) === value + 1) yield { from, to, count }
      }
      if (empty >= 0 && count < column.length) yield { from, to: empty, count }
    }
  }
}

/** How good it looks, by the cards that lie face up: few covered cards, long runs of one house, room to move. */
export function worth({ columns, covered, towers }: Position): number {
  let sum = towers * 200
  for (let i = 0; i < columns.length; i++) {
    const column = columns[i]!
    const down = covered[i]!
    if (!column) {
      sum += 60
      continue
    }
    sum -= down * 16
    if (!down) sum += valueOf(column.charCodeAt(0)) === 13 ? 14 : 6
    let run = 1
    for (let k = down + 1; k < column.length; k++) {
      const card = column.charCodeAt(k)
      const below = column.charCodeAt(k - 1)
      if (joins(card, below)) sum += 3 + ++run * 0.6
      else {
        run = 1
        sum -= valueOf(card) === valueOf(below) - 1 ? 1 : 6 + (13 - valueOf(below)) * 0.15
      }
    }
  }
  return sum
}
