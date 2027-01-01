import type { Move, Table } from '../engine/table'
import { COLUMNS, HOUSES, type KlondikeOptions } from '../rules/klondike/rules'
import { asMoves, searchWin, type Solution, type Step } from './solve'
import { comingUp, fits, houseOf, numberOf as number, valueOf } from './position'

/**
 * Can any sequence of legal moves still turn over a face-down card in a column?
 * Winning needs every card face up, so a "no" means that the game is lost. "no" is said only after every
 * position that can be reached has been looked at; if that takes too long, the answer is "unknown".
 */
export type Reveal = 'yes' | 'no' | 'unknown'

interface Position {
  /** The face-up cards of each column, lowest first. */
  readonly columns: readonly (readonly number[])[]
  /** How many cards each house has at home. */
  readonly home: readonly number[]
  /** Waste and stock as one row, in the order in which they come up. */
  readonly row: readonly number[]
  /** How many cards of the row lie on the waste. */
  readonly drawn: number
  /** How the search got here. */
  readonly step?: Omit<Step, 'weight'>
  readonly before?: Position
}

const allFaceUp = (table: Table) => COLUMNS.every((column) => table[column]!.every((card) => card.faceUp))

/**
 * Is there a way on? As long as cards lie face down, that means turning over another one. With every card face up it
 * means winning, as in draw 3 the stock can still be blocked. Nothing is given away then: no card is hidden any more.
 */
export function* searchWayOn(table: Table, options: KlondikeOptions, limit: number, shortest = false): Generator<void, Solution> {
  return yield* allFaceUp(table) ? searchWin(table, options, limit) : searchReveal(table, options, limit, shortest)
}

/** The way on as moves: a short one, or any if the short one takes too long to find. Null if none was found. */
export function* searchWay(table: Table, options: KlondikeOptions, limit: number): Generator<void, Move[] | null> {
  let found = yield* searchWayOn(table, options, limit, true)
  if (found.answer === 'unknown') found = yield* searchWayOn(table, options, limit)
  return found.answer === 'yes' ? found.moves : null
}

/**
 * The search itself, in portions: it yields now and then, so that the page can breathe.
 * Until a card turns over, the face-down cards never change, so only the face-up ones are followed.
 * Going deep first finds some way quickly; `shortest` goes wide and finds one with the fewest steps.
 */
export function* searchReveal(table: Table, { draw }: KlondikeOptions, limit: number, shortest = false): Generator<void, Solution> {
  const covers = COLUMNS.map((column) => table[column]!.some((card) => !card.faceUp))
  // With everything face up, this question has no meaning.
  if (!covers.includes(true)) return { answer: 'yes', moves: [] }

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

  const yes = (at: Position, last: Omit<Step, 'weight'>): Solution => {
    const path = [last]
    for (let p: Position | undefined = at; p?.step; p = p.before) path.push(p.step)
    return { answer: 'yes', moves: asMoves(table, { draw }, start.row, path.reverse()) }
  }

  let steps = 0
  const following = () => (shortest ? open[steps] : open.pop())
  for (let at = following(); at; at = following()) {
    if (++steps % 200 === 0) yield
    const next: Position[] = []
    const { columns } = at
    const go = (kind: Step['kind'], from: number, to: number, count: number, rest: Partial<Position>) =>
      next.push({ ...at!, ...rest, before: at!, step: { kind, from, to, count } })
    const onto = (to: number, cards: readonly number[]) => (column: readonly number[], i: number) =>
      i === to ? [...column, ...cards] : column

    const ups = comingUp(at.row.length, at.drawn, draw)
    const taken = (up: number) => ({ row: at!.row.toSpliced(up - 1, 1), drawn: up - 1 })

    for (const up of ups) {
      const card = at.row[up - 1]!
      if (isHome(at, card)) go('row-home', up, 0, 1, { ...taken(up), home: withHome(at, card, 1) })
      columns.forEach((column, to) => fits(card, column) && go('row-column', up, to, 1, { ...taken(up), columns: columns.map(onto(to, [card])) }))
    }
    at.home.forEach((count, house) => {
      if (!count) return
      const card = house * 13 + count - 1
      columns.forEach((column, to) => fits(card, column) && go('home-column', house, to, 1, { columns: columns.map(onto(to, [card])), home: withHome(at!, card, -1) }))
    })
    for (let from = 0; from < columns.length; from++) {
      const column = columns[from]!
      const top = column.at(-1)
      if (top === undefined) continue
      if (isHome(at, top)) {
        if (column.length === 1 && covers[from]) return yes(at, { kind: 'column-home', from, to: 0, count: 1 })
        go('column-home', from, 0, 1, { columns: columns.map((cards, i) => (i === from ? cards.slice(0, -1) : cards)), home: withHome(at, top, 1) })
      }
      // Every part of a run, not only the whole of it.
      for (let first = 0; first < column.length; first++) {
        const part = column.slice(first)
        for (let to = 0; to < columns.length; to++) {
          if (to === from || !fits(part[0]!, columns[to]!)) continue
          if (first === 0 && covers[from]) return yes(at, { kind: 'column-column', from, to, count: part.length })
          go('column-column', from, to, part.length, { columns: columns.map((cards, i) => (i === from ? cards.slice(0, first) : onto(to, part)(cards, i))) })
        }
      }
    }
    for (const position of next) {
      const key = name(position)
      if (seen.has(key)) continue
      if (seen.size > limit) return { answer: 'unknown' }
      seen.add(key)
      open.push(position)
    }
  }
  return { answer: 'no' }
}

/** The whole search in one go. */
export function canReveal(table: Table, options: KlondikeOptions, limit: number): Reveal {
  const search = searchReveal(table, options, limit)
  for (;;) {
    const step = search.next()
    if (step.done) return step.value.answer
  }
}
