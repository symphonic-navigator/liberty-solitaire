import { applySteps, type Move, type Table } from '../engine/table'
import { COLUMNS, HOUSES, klondike, type KlondikeOptions } from '../rules/klondike/rules'
import { comingUp, fits, houseOf, isRed, positionOf, valueOf } from './position'

/** Can this be won? "yes" comes with the moves; "no" is said only after everything that matters was tried. */
export type Solution = { readonly answer: 'yes'; readonly moves: Move[] } | { readonly answer: 'no' | 'unknown' }

type Kind = 'column-home' | 'row-home' | 'column-column' | 'row-column' | 'home-column'
export interface Step {
  readonly kind: Kind
  /** A column, a house, or for the row how many cards lie on the waste when its top card is played. */
  readonly from: number
  readonly to: number
  /** How many cards. */
  readonly count: number
  /** The most promising is tried first. */
  readonly weight: number
}

/** Each position is kept exactly, in four whole numbers, so that two different ones are never taken for the same. */
class Positions {
  size = 0
  private room = 1 << 12
  private cells = new Int32Array(this.room * 4)

  /** False if it was there already. `d` must not be 0. */
  add(a: number, b: number, c: number, d: number): boolean {
    if (this.size * 2 > this.room) this.grow()
    const { cells } = this
    for (let i = this.start(a, b, c, d); ; i = (i + 4) & (cells.length - 1)) {
      if (cells[i + 3] === 0) {
        cells[i] = a
        cells[i + 1] = b
        cells[i + 2] = c
        cells[i + 3] = d
        this.size++
        return true
      }
      if (cells[i] === a && cells[i + 1] === b && cells[i + 2] === c && cells[i + 3] === d) return false
    }
  }

  private start(a: number, b: number, c: number, d: number) {
    let h = Math.imul(a ^ (a >>> 15), 0x9e3779b1)
    h = Math.imul(h ^ (h >>> 15) ^ b, 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13) ^ c, 0xc2b2ae35)
    h = Math.imul(h ^ (h >>> 16) ^ d, 0x27d4eb2f)
    return ((h ^ (h >>> 15)) & (this.room - 1)) * 4
  }

  private grow() {
    const old = this.cells
    this.room *= 2
    this.cells = new Int32Array(this.room * 4)
    this.size = 0
    for (let i = 0; i < old.length; i += 4) if (old[i + 3]) this.add(old[i]!, old[i + 1]!, old[i + 2]!, old[i + 3]!)
  }
}

/**
 * Looks for a win from here, knowing every card, in portions: it yields now and then, so that the page can breathe.
 * It leaves out moves that can never matter. Each of these shortcuts is compared with a plain search in the tests:
 * - Stock and waste are one row; only the cards that can come up by drawing count, not the draws themselves.
 * - A card goes home at once when no other card can need it any more.
 * - Part of a run moves only if that frees a card for its foundation.
 * - An Architect at the bottom of a column stays there.
 */
export function* searchWin(table: Table, { draw }: KlondikeOptions, limit: number): Generator<void, Solution> {
  const start = positionOf(table)
  const columns = start.columns.map((column) => [...column])
  const covered = [...start.covered]
  const home = [...start.home]
  let { row, drawn } = start
  const firstRow = row
  const bitInRow = new Map(row.map((card, i) => [card, 1 << i]))
  const seen = new Positions()

  /** Remembers the position; false if it was known. */
  const remember = () => {
    const homes = home[0]! | (home[1]! << 4) | (home[2]! << 8) | (home[3]! << 12)
    let depths = 0
    let untouched = 0
    // Which of its two possible neighbours each covered card lies on. Empty columns and Architects are alike.
    let low = 0
    let high = 0
    for (let i = 0; i < 7; i++) {
      const column = columns[i]!
      depths = depths * (i + 1) + covered[i]!
      if (!covered[i] && column.length && column[0] === start.columns[i]![0]) untouched |= 1 << i
      for (let k = covered[i]! + 1; k < column.length; k++) {
        if (houseOf(column[k - 1]!) & 1) {
          const card = column[k]!
          if (card < 26) low |= 1 << card
          else high |= 1 << (card - 26)
        }
      }
    }
    let left = 0
    for (const card of row) left |= bitInRow.get(card)!
    const offBeat = draw > 1 && drawn % draw && drawn < row.length ? drawn : 0
    return seen.add(
      homes | (depths << 16), // 16 + 13 bits
      low | ((untouched & 63) << 26), // 26 + 6
      high | ((untouched >> 6) << 26), // 26 + 1
      (left << 5) | (offBeat + 1), // 24 + 5
    )
  }

  /** Whatever could lie on this card can go home itself, so nothing will need it. */
  const isFree = (card: number) => {
    const value = valueOf(card)
    const other = isRed(card) ? 2 : 0
    return home[other]! >= value - 2 && home[other + 1]! >= value - 2 && home[houseOf(card) ^ 1]! >= value - 3
  }
  const isNext = (card: number) => home[houseOf(card)] === valueOf(card) - 1

  /** The steps worth trying, best last. */
  const choices = (): Step[] => {
    const out: Step[] = []
    for (let from = 0; from < 7; from++) {
      const column = columns[from]!
      const top = column.at(-1)
      if (top === undefined || !isNext(top)) continue
      const step: Step = { kind: 'column-home', from, to: 0, count: 1, weight: covered[from] && column.length - 1 === covered[from] ? 90 : 50 }
      if (isFree(top)) return [step]
      out.push(step)
    }
    const ups = comingUp(row.length, drawn, draw)
    for (const from of ups) {
      const card = row[from - 1]!
      if (!isNext(card)) continue
      const step: Step = { kind: 'row-home', from, to: 0, count: 1, weight: 40 }
      // In draw 3, a card that leaves the row changes what else comes up. In draw 1 it doesn't.
      if (draw === 1 && isFree(card)) return [step]
      out.push(step)
    }
    const empty = columns.findIndex((column) => !column.length)
    for (let from = 0; from < 7; from++) {
      const column = columns[from]!
      for (let k = covered[from]!; k < column.length; k++) {
        const card = column[k]!
        const whole = k === covered[from]
        const count = column.length - k
        if (valueOf(card) === 13) {
          if (covered[from] && empty >= 0) out.push({ kind: 'column-column', from, to: empty, count, weight: 80 })
          continue
        }
        if (!whole && !isNext(column[k - 1]!)) continue
        const weight = whole ? (covered[from] ? 80 + covered[from]! : 35) : 30
        for (let to = 0; to < 7; to++) {
          if (to !== from && columns[to]!.length && fits(card, columns[to]!)) out.push({ kind: 'column-column', from, to, count, weight })
        }
      }
    }
    for (const from of ups) {
      const card = row[from - 1]!
      if (valueOf(card) === 13) {
        if (empty >= 0) out.push({ kind: 'row-column', from, to: empty, count: 1, weight: 25 })
        continue
      }
      for (let to = 0; to < 7; to++)
        if (columns[to]!.length && fits(card, columns[to]!)) out.push({ kind: 'row-column', from, to, count: 1, weight: 20 })
    }
    for (let house = 0; house < 4; house++) {
      const value = home[house]!
      if (value < 2) continue
      const card = house * 13 + value - 1
      home[house]!--
      const pointless = isFree(card)
      home[house]!++
      if (pointless) continue
      // An Architect comes back to an empty column, so that a Navigator can wait on him.
      if (value === 13) {
        if (empty >= 0) out.push({ kind: 'home-column', from: house, to: empty, count: 1, weight: 5 })
        continue
      }
      for (let to = 0; to < 7; to++)
        if (columns[to]!.length && fits(card, columns[to]!)) out.push({ kind: 'home-column', from: house, to, count: 1, weight: 5 })
    }
    return out.sort((a, b) => a.weight - b.weight)
  }

  /** Does the step and gives back how to undo it. */
  const take = ({ kind, from, to, count }: Step): (() => void) => {
    const turnOver = () => {
      if (!covered[from] || columns[from]!.length > covered[from]!) return false
      covered[from]!--
      return true
    }
    if (kind === 'row-home' || kind === 'row-column') {
      const before = [row, drawn] as const
      const card = row[from - 1]!
      row = row.toSpliced(from - 1, 1)
      drawn = from - 1
      if (kind === 'row-home') home[houseOf(card)]!++
      else columns[to]!.push(card)
      return () => {
        if (kind === 'row-home') home[houseOf(card)]!--
        else columns[to]!.pop()
        ;[row, drawn] = before
      }
    }
    if (kind === 'home-column') {
      home[from]!--
      columns[to]!.push(from * 13 + home[from]!)
      return () => {
        columns[to]!.pop()
        home[from]!++
      }
    }
    const cards = columns[from]!.splice(-count)
    if (kind === 'column-home') home[houseOf(cards[0]!)]!++
    else columns[to]!.push(...cards)
    const turned = turnOver()
    return () => {
      if (turned) covered[from]!++
      if (kind === 'column-home') home[houseOf(cards[0]!)]!--
      else columns[to]!.length -= count
      columns[from]!.push(...cards)
    }
  }

  const isWon = () => home.every((count) => count === 13)
  const path: { step: Step | null; undo: () => void; open: Step[] }[] = []
  remember()
  path.push({ step: null, undo: () => {}, open: choices() })
  let steps = 0
  while (path.length) {
    if (isWon()) return { answer: 'yes', moves: asMoves(table, { draw }, firstRow, path.flatMap((p) => p.step ?? [])) }
    if (++steps % 500 === 0) yield
    const here = path.at(-1)!
    const step = here.open.pop()
    if (!step) {
      here.undo()
      path.pop()
      continue
    }
    const undo = take(step)
    if (!remember()) {
      undo()
      continue
    }
    if (seen.size > limit) return { answer: 'unknown' }
    path.push({ step, undo, open: choices() })
  }
  return { answer: 'no' }
}

/** The steps as moves of the game, with all the draws between them. The rules check every one of them. */
export function asMoves(start: Table, options: KlondikeOptions, row: readonly number[], path: readonly Omit<Step, 'weight'>[]): Move[] {
  const out: Move[] = []
  let table = start
  const play = (move: Move) => {
    const steps = klondike.steps(table, move, options)
    if (!steps) throw new Error(`The solver made an illegal move from ${move.from} to ${move.to}`)
    table = applySteps(table, steps)
    out.push(move)
  }
  for (const { kind, from, to, count } of path) {
    if (kind === 'home-column') play({ from: HOUSES[from]!, to: COLUMNS[to]!, count })
    else if (kind === 'column-column') play({ from: COLUMNS[from]!, to: COLUMNS[to]!, count })
    else if (kind === 'column-home') play({ from: COLUMNS[from]!, to: table[COLUMNS[from]!]!.at(-1)!.house, count })
    else {
      // Two passes bring up everything that can come up.
      for (let i = 0; table.waste!.length !== from; i++) {
        if (i > 2 * row.length + 2) throw new Error('The solver waits for a card that never comes up')
        play(klondike.drawMove(table, options)!)
      }
      play({ from: 'waste', to: kind === 'row-home' ? table.waste!.at(-1)!.house : COLUMNS[to]!, count })
    }
  }
  return out
}

/** The whole search in one go. */
export function solve(table: Table, options: KlondikeOptions, limit: number): Solution {
  const search = searchWin(table, options, limit)
  for (;;) {
    const step = search.next()
    if (step.done) return step.value
  }
}
