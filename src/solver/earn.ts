import type { Move, Table } from '../engine/table'
import type { KlondikeOptions } from '../rules/klondike/rules'
import { fits, houseOf, positionOf, valueOf, type Position } from './position'
import { asMoves, type Solution, type Step } from './solve'

type Made = Omit<Step, 'weight'>

interface Place extends Position {
  /** How many times the waste can still be turned over. */
  readonly turns: number
  /** How many cards were taken back from their foundations, and have to go home again before anything is earned. */
  readonly owed: number
  readonly step?: Made
  readonly before?: Place
}

/** Which cards can lie on top of the waste without playing any, counted from 1, and whether the waste is turned over for it. */
function comingUp(length: number, drawn: number, draw: number, turns: number): Map<number, 0 | 1> {
  const out = new Map<number, 0 | 1>()
  if (drawn) out.set(drawn, 0)
  // More than one turnover brings up nothing new.
  for (const turn of turns ? ([0, 1] as const) : ([0] as const)) {
    for (let at = turn ? 0 : drawn; at < length; ) {
      at = Math.min(at + draw, length)
      if (!out.has(at)) out.set(at, turn)
    }
  }
  return out
}

/**
 * Can any sequence of legal moves bring one more card home, if the waste may be turned over only `turns` more times?
 * In Vegas a "no" means that there is nothing more to earn. It is said only after every position that can be reached has been
 * looked at; if that takes too long, the answer is "unknown". It works in portions, so that the page can breathe.
 * Going deep first finds some way quickly; `shortest` goes wide and finds one with the fewest steps.
 */
export function* searchEarn(table: Table, { draw }: KlondikeOptions, turns: number, limit: number, shortest = false): Generator<void, Solution> {
  const start: Place = { ...positionOf(table), turns, owed: 0 }

  /** Two positions get the same name only if they differ in nothing but the order of columns without face-down cards. */
  const name = ({ columns, covered, home, row, drawn, turns }: Place) => {
    const text = (cards: readonly number[]) => String.fromCharCode(...cards.map((card) => card + 64))
    const named = columns.map((cards, i) => (covered[i] ? `${i}${covered[i]}` : '-') + text(cards.slice(covered[i]))).sort()
    return `${named.join('/')}/${home.join()}/${text(row)}/${drawn}/${turns}`
  }

  const seen = new Set([name(start)])
  const open = [start]

  let steps = 0
  const following = () => (shortest ? open[steps] : open.pop())
  for (let at = following(); at; at = following()) {
    if (++steps % 200 === 0) yield
    const here = at
    const { columns, covered, home, row, drawn, turns, owed } = here
    const isNext = (card: number) => home[houseOf(card)] === valueOf(card) - 1
    /** The most promising are looked at first. */
    const turning: Place[] = []
    const others: Place[] = []
    const back: Place[] = []
    let last: Made | null = null

    const go = (into: Place[], step: Made, rest: Partial<Place>) => void into.push({ ...here, ...rest, step, before: here })
    const goHome = (into: Place[], step: Made, card: number, rest: Partial<Place>) => {
      if (!owed) last = step
      else go(into, step, { ...rest, owed: owed - 1, home: home.map((n, h) => (h === houseOf(card) ? n + 1 : n)) })
    }
    /** Without the top cards of a column. The one beneath them turns over. */
    const without = (from: number, count: number) => {
      const rest = columns[from]!.slice(0, -count)
      return { rest, covered: covered.map((n, i) => (i === from && n === rest.length ? Math.max(0, n - 1) : n)) }
    }

    for (const [up, turn] of comingUp(row.length, drawn, draw, turns)) {
      const card = row[up - 1]!
      const taken = { row: row.toSpliced(up - 1, 1), drawn: up - 1, turns: turns - turn }
      if (isNext(card)) goHome(others, { kind: 'row-home', from: up, to: 0, count: 1 }, card, taken)
      columns.forEach((column, to) => {
        if (fits(card, column)) go(others, { kind: 'row-column', from: up, to, count: 1 }, { ...taken, columns: columns.map((c, i) => (i === to ? [...c, card] : c)) })
      })
    }
    home.forEach((count, house) => {
      if (!count) return
      const card = house * 13 + count - 1
      columns.forEach((column, to) => {
        if (!fits(card, column)) return
        go(back, { kind: 'home-column', from: house, to, count: 1 }, {
          owed: owed + 1, home: home.map((n, h) => (h === house ? n - 1 : n)), columns: columns.map((c, i) => (i === to ? [...c, card] : c)),
        })
      })
    })
    columns.forEach((column, from) => {
      const top = column.at(-1)
      if (top === undefined) return
      if (isNext(top)) {
        const { rest, covered } = without(from, 1)
        goHome(others, { kind: 'column-home', from, to: 0, count: 1 }, top, { covered, columns: columns.map((c, i) => (i === from ? rest : c)) })
      }
      for (let first = covered[from]!; first < column.length; first++) {
        const part = column.slice(first)
        columns.forEach((target, to) => {
          if (to === from || !fits(part[0]!, target)) return
          const { rest, covered: after } = without(from, part.length)
          go(first && first === covered[from] ? turning : others, { kind: 'column-column', from, to, count: part.length }, {
            covered: after, columns: columns.map((c, i) => (i === from ? rest : i === to ? [...c, ...part] : c)),
          })
        })
      }
    })

    if (last) {
      const path: Made[] = [last]
      for (let p: Place | undefined = here; p?.step; p = p.before) path.push(p.step)
      return { answer: 'yes', moves: asMoves(table, { draw }, start.row, path.reverse()) }
    }
    for (const place of shortest ? [...turning, ...others, ...back] : [...back, ...others, ...turning]) {
      const key = name(place)
      if (seen.has(key)) continue
      if (seen.size > limit) return { answer: 'unknown' }
      seen.add(key)
      open.push(place)
    }
  }
  return { answer: 'no' }
}

/** A way to the next card at home: a short one, or any if the short one takes too long to find. Null if none was found. */
export function* searchEarning(table: Table, options: KlondikeOptions, turns: number, limit: number): Generator<void, Move[] | null> {
  let found = yield* searchEarn(table, options, turns, limit, true)
  if (found.answer === 'unknown') found = yield* searchEarn(table, options, turns, limit)
  return found.answer === 'yes' ? found.moves : null
}
