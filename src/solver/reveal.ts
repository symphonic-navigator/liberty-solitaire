import type { Card, Table } from '../engine/table'
import { COLUMNS, HOUSES, type KlondikeOptions } from '../rules/klondike/rules'

/**
 * Can any sequence of legal moves still turn over a face-down card in a column?
 * Winning needs every card face up, so a "no" means that the game is lost. "no" is said only after every
 * position that can be reached has been looked at; if that takes too long, the answer is "unknown".
 */
export type Reveal = 'yes' | 'no' | 'unknown'

// A card is a number from 0 to 51: house * 13 + value - 1. Sun and Comet are red, Moon and Star black.
const valueOf = (card: number) => (card % 13) + 1
const houseOf = (card: number) => Math.floor(card / 13)
const isRed = (card: number) => card < 26
const follows = (upper: number, lower: number) => isRed(upper) !== isRed(lower) && valueOf(upper) === valueOf(lower) - 1

interface Position {
  /** The face-up cards of each column, lowest first. */
  readonly columns: readonly (readonly number[])[]
  /** How many cards each house has at home. */
  readonly home: readonly number[]
  /** Waste and stock as one row, in the order in which they come up. */
  readonly row: readonly number[]
  /** How many cards of the row lie on the waste. */
  readonly drawn: number
}

/** Which cards of the row can lie on top of the waste without playing any: counted from 1, over all passes. */
function comingUp({ row, drawn }: Position, draw: number): number[] {
  const all = new Set<number>()
  if (drawn) all.add(drawn)
  for (const start of [drawn, 0]) {
    for (let at = start; at < row.length; ) {
      at = Math.min(at + draw, row.length)
      all.add(at)
    }
  }
  return [...all]
}

/**
 * The search itself, in portions: it yields now and then, so that the page can breathe.
 * Until a card turns over, the face-down cards never change, so only the face-up ones are followed.
 */
export function* searchReveal(table: Table, { draw }: KlondikeOptions, limit: number): Generator<void, Reveal> {
  const number = (card: Card) => HOUSES.indexOf(card.house) * 13 + card.value - 1
  const covers = COLUMNS.map((column) => table[column]!.some((card) => !card.faceUp))
  // With everything face up, this question has no meaning, and nothing is called lost.
  if (!covers.includes(true)) return 'yes'

  const start: Position = {
    columns: COLUMNS.map((column) => table[column]!.filter((card) => card.faceUp).map(number)),
    home: HOUSES.map((house) => table[house]!.length),
    row: [...table.waste!, ...table.stock!.toReversed()].map(number),
    drawn: table.waste!.length,
  }

  /** Positions that allow the same moves get the same name: columns may be swapped, and so may whole draws. */
  const name = ({ columns, home, row, drawn }: Position) => {
    const sorted = columns.map((cards, i) => (covers[i] ? '+' : '-') + String.fromCharCode(...cards.map((x) => x + 64))).sort()
    const offBeat = draw > 1 && drawn % draw && drawn < row.length ? drawn : 0
    return `${sorted.join('')}/${home.join()}/${String.fromCharCode(...row.map((x) => x + 64))}/${offBeat}`
  }

  const seen = new Set([name(start)])
  const open = [start]
  const isHome = (at: Position, card: number) => at.home[houseOf(card)] === valueOf(card) - 1
  const withHome = (at: Position, card: number, by: 1 | -1) => at.home.map((n, h) => (h === houseOf(card) ? n + by : n))
  const fits = (card: number, column: readonly number[]) =>
    column.length ? follows(card, column.at(-1)!) : valueOf(card) === 13

  let steps = 0
  for (let at = open.pop(); at; at = open.pop()) {
    if (++steps % 200 === 0) yield
    const next: Position[] = []
    const { columns } = at
    const put = (change: (column: readonly number[], i: number) => readonly number[], rest: Partial<Position> = {}) =>
      next.push({ ...at!, ...rest, columns: columns.map(change) })
    const onto = (to: number, cards: readonly number[]) => (column: readonly number[], i: number) =>
      i === to ? [...column, ...cards] : column

    const ups = comingUp(at, draw)
    const taken = (up: number) => ({ row: at!.row.toSpliced(up - 1, 1), drawn: up - 1 })

    for (const up of ups) {
      const card = at.row[up - 1]!
      if (isHome(at, card)) next.push({ ...at, ...taken(up), home: withHome(at, card, 1) })
      columns.forEach((column, to) => fits(card, column) && put(onto(to, [card]), taken(up)))
    }
    at.home.forEach((count, house) => {
      if (!count) return
      const card = house * 13 + count - 1
      columns.forEach((column, to) => fits(card, column) && put(onto(to, [card]), { home: withHome(at!, card, -1) }))
    })
    for (let from = 0; from < columns.length; from++) {
      const column = columns[from]!
      const top = column.at(-1)
      if (top === undefined) continue
      if (isHome(at, top)) {
        if (column.length === 1 && covers[from]) return 'yes'
        put((cards, i) => (i === from ? cards.slice(0, -1) : cards), { home: withHome(at, top, 1) })
      }
      // Every part of a run, not only the whole of it.
      for (let first = 0; first < column.length; first++) {
        const part = column.slice(first)
        for (let to = 0; to < columns.length; to++) {
          if (to === from || !fits(part[0]!, columns[to]!)) continue
          if (first === 0 && covers[from]) return 'yes'
          put((cards, i) => (i === from ? cards.slice(0, first) : onto(to, part)(cards, i)))
        }
      }
    }
    for (const position of next) {
      const key = name(position)
      if (seen.has(key)) continue
      if (seen.size > limit) return 'unknown'
      seen.add(key)
      open.push(position)
    }
  }
  return 'no'
}

/** The whole search in one go. */
export function canReveal(table: Table, options: KlondikeOptions, limit: number): Reveal {
  const search = searchReveal(table, options, limit)
  for (;;) {
    const step = search.next()
    if (step.done) return step.value
  }
}
