import { randomSource } from '../engine/random'
import type { Move, Table } from '../engine/table'
import { COLUMNS, HOUSES, type KlondikeOptions } from '../rules/klondike/rules'
import { asMoves, type Step } from './solve'
import { comingUp, fits, houseOf, positionOf, valueOf, type Position } from './position'

/** A card or a run that a sensible person might move. */
interface Idea {
  /** A column, or for the row how many cards lie on the waste when its top card is played. */
  readonly from: { readonly column: number } | { readonly row: number }
  /** A column, or the card's own foundation. */
  readonly to: number | 'home'
  readonly count: number
  /** How good it looks. */
  readonly weight: number
}

/**
 * What a sensible person would consider, from the face-up cards and those cards of the row that come up at `ups`.
 * The same rules of thumb play the deals when they are rated, and give the hints.
 */
function ideas({ columns, covered, home, row }: Position, ups: readonly number[]): Idea[] {
  const out: Idea[] = []
  const isNext = (card: number) => home[houseOf(card)] === valueOf(card) - 1
  const low = (card: number) => (valueOf(card) < 3 ? 60 : 0)
  const empty = columns.findIndex((column) => !column.length)
  // To empty a column makes sense only for an Architect who is waiting for one.
  const architectWaits =
    ups.some((up) => valueOf(row[up - 1]!) === 13) || columns.some((column, i) => covered[i]! && valueOf(column[covered[i]!]!) === 13)

  columns.forEach((column, i) => {
    const from = { column: i }
    const top = column.at(-1)
    if (top === undefined) return
    const first = covered[i]!
    if (isNext(top)) out.push({ from, to: 'home', count: 1, weight: column.length - 1 === first ? 60 : 30 + low(top) })
    for (let k = first; k < column.length; k++) {
      const card = column[k]!
      const whole = k === first
      const count = column.length - k
      if (valueOf(card) === 13) {
        if (first && empty >= 0) out.push({ from, to: empty, count, weight: 60 })
        continue
      }
      if (whole ? !first && !architectWaits : !isNext(column[k - 1]!)) continue
      columns.forEach((target, to) => {
        if (to !== i && target.length && fits(card, target)) out.push({ from, to, count, weight: whole ? 50 + first * 3 : 20 })
      })
    }
  })
  for (const up of ups) {
    const card = row[up - 1]!
    const from = { row: up }
    if (isNext(card)) out.push({ from, to: 'home', count: 1, weight: 35 + low(card) })
    if (valueOf(card) === 13) {
      if (empty >= 0) out.push({ from, to: empty, count: 1, weight: 25 })
    } else {
      columns.forEach((target, to) => {
        if (target.length && fits(card, target)) out.push({ from, to, count: 1, weight: 20 })
      })
    }
  }
  return out
}

function best(all: readonly Idea[], mood: () => number): Idea | null {
  let found: Idea | null = null
  let most = -1
  for (const idea of all) {
    const weight = idea.weight + mood()
    if (weight > most) [found, most] = [idea, weight]
  }
  return found
}

/** How far the player strays from the rules of thumb. */
const MOOD = 30

type Path = Omit<Step, 'weight'>[]

/** One game of the simple player, and how it was won. It knows the row, as anybody does after one pass, but no face-down card of a column. */
function plays(start: Position, draw: number, chance: () => number): Path | null {
  const columns = start.columns.map((column) => [...column])
  const covered = [...start.covered]
  const home = [...start.home]
  const row = [...start.row]
  let { drawn } = start
  const path: Path = []
  const mood = () => chance() * MOOD
  const goHome = (card: number) => void home[houseOf(card)]!++
  for (;;) {
    if (home.every((count) => count === 13)) return path
    const idea = best(ideas({ columns, covered, home, row, drawn }, comingUp(row.length, drawn, draw)), mood)
    if (!idea) return null
    const { from, to, count } = idea
    if ('row' in from) {
      path.push(to === 'home' ? { kind: 'row-home', from: from.row, to: 0, count } : { kind: 'row-column', from: from.row, to, count })
      const [card] = row.splice(from.row - 1, 1)
      drawn = from.row - 1
      if (to === 'home') goHome(card!)
      else columns[to]!.push(card!)
      continue
    }
    const column = columns[from.column]!
    const first = covered[from.column]!
    const cards = column.splice(-count)
    path.push(to === 'home' ? { kind: 'column-home', from: from.column, to: 0, count } : { kind: 'column-column', from: from.column, to, count })
    if (to === 'home') goHome(cards[0]!)
    else {
      columns[to]!.push(...cards)
      // Part of a run moved only to send the card beneath it home, so that follows at once.
      if (column.length > first) {
        path.push({ kind: 'column-home', from: from.column, to: 0, count: 1 })
        goHome(column.pop()!)
      }
    }
    if (column.length === first && first) covered[from.column]!--
  }
}

/** How many of its games with this deal the simple player wins, from 0 to 1. Always the same for the same deal. */
export const easeOf = (table: Table, options: KlondikeOptions, seed: number, games = 400): number =>
  pathsOf(table, options, seed, games).length / games

/** The games that the simple player wins, as moves. */
export const winsOf = (table: Table, options: KlondikeOptions, seed: number, games = 400): Move[][] =>
  pathsOf(table, options, seed, games).map((path) => asMoves(table, options, positionOf(table).row, path))

function pathsOf(table: Table, { draw }: KlondikeOptions, seed: number, games: number): Path[] {
  const start = positionOf(table)
  const next = randomSource(seed)
  const chance = () => next() / 2 ** 32
  return Array.from({ length: games }, () => plays(start, draw, chance)).filter((path) => path !== null)
}

/** The best move by what lies face up, apart from drawing. Null if nothing looks useful. */
export function suggest(table: Table): Move | null {
  const waste = table.waste!.length
  const idea = best(ideas(positionOf(table), waste ? [waste] : []), () => 0)
  if (!idea) return null
  const from = 'row' in idea.from ? 'waste' : COLUMNS[idea.from.column]!
  const to = idea.to === 'home' ? HOUSES.find((house) => house === table[from]!.at(-1)!.house)! : COLUMNS[idea.to]!
  return { from, to, count: idea.count }
}
