import { randomSource } from '../../engine/random'
import type { Move, Table } from '../../engine/table'
import { PEAKS } from '../../rules/tripeaks/rules'
import { ALL, cardsOf, draw, isFree, positionOf, take, takesFrom, type Cards, type Position } from './position'
import { moveOf } from './solve'

/** How far the player strays from the rules of thumb. */
const MOOD = 3
/** So many cards ahead somebody looks. */
const AHEAD = 6

/**
 * What a run is worth that begins here: its cards, and a little more for each that it turns over.
 * `open`: the cards that lie face up. What turns over during the run is not known beforehand.
 */
function run(cards: Cards, at: Position, open: number, ahead: number): number {
  let most = 0
  if (!ahead) return most
  for (const i of takesFrom(cards, at)) {
    if (!(open & (1 << i))) continue
    const next = take(cards, at, i)
    most = Math.max(most, 1 + turned(at.peaks, next.peaks) * 0.5 + run(cards, next, open, ahead - 1))
  }
  return most
}
function turned(before: number, after: number): number {
  let count = 0
  for (let i = 0; i < PEAKS.length; i++) if (isFree(after, i) && !isFree(before, i)) count++
  return count
}
const openNow = (peaks: number) => PEAKS.reduce((bits, _, i) => (isFree(peaks, i) ? bits | (1 << i) : bits), 0)

/** The same rules of thumb play the deals when they are rated, and give the hints. Null if no card fits. */
function best(cards: Cards, at: Position, ahead: number, mood: () => number): number | null {
  let found: number | null = null
  let most = -1
  const takes = takesFrom(cards, at)
  if (takes.length === 1) return takes[0]!
  const open = openNow(at.peaks)
  for (const i of takes) {
    const next = take(cards, at, i)
    const weight = turned(at.peaks, next.peaks) * 0.5 + run(cards, next, open, ahead) + mood()
    if (weight > most) [found, most] = [i, weight]
  }
  return found
}

/** One game of the simple player. It takes whatever it can. Null if it isn't won. */
function plays(cards: Cards, start: Position, mood: () => number): number[] | null {
  const path: number[] = []
  let at = start
  while (at.peaks !== ALL) {
    const i = best(cards, at, AHEAD, mood)
    const next = i === null ? draw(cards, at) : take(cards, at, i)
    if (!next) return null
    at = next
    path.push(i ?? -1)
  }
  return path
}

function* games(table: Table, seed: number, count: number) {
  const cards = cardsOf(table)
  const start = positionOf(table)
  const next = randomSource(seed)
  const mood = () => (next() / 2 ** 32) * MOOD
  for (let i = 0; i < count; i++) yield plays(cards, start, mood)
}

const GAMES = 200
/** How many of its games with this deal the simple player wins, from 0 to 1. Always the same for the same deal. */
export function easeOf(table: Table, seed: number, count = GAMES): number {
  let won = 0
  for (const path of games(table, seed, count)) if (path) won++
  return won / count
}

/** The same games, but only those it wins, as moves. */
export const winsOf = (table: Table, seed: number, count = GAMES): Move[][] =>
  [...games(table, seed, count)].flatMap((path) => (path ? [path.map(moveOf)] : []))

/** The best move by the cards that lie face up, or one from the stock. Null if neither is left. */
export function suggest(table: Table): Move | null {
  const i = best(cardsOf(table), positionOf(table), PEAKS.length, () => 0)
  return i === null ? (table.stock!.length ? moveOf(-1) : null) : moveOf(i)
}
