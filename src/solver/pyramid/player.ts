import { randomSource } from '../../engine/random'
import type { Move, Table } from '../../engine/table'
import { COVERS, GONE, pyramid as rules, TURNOVERS } from '../../rules/pyramid/rules'
import { ALL, asMove, cardsOf, draw, isDead, isFree, positionOf, take, takesFrom, type Cards, type Position, type Take } from './position'

/** How far the player strays from the rules of thumb. */
const MOOD = 1.5
/** How often a pair is overlooked. */
const OVERLOOKS = 0.05

/** How many cards would become free. */
function frees(before: number, after: number): number {
  let count = 0
  for (let i = 0; i < COVERS.length; i++) if (isFree(after, i) && !isFree(before, i)) count++
  return count
}

/** The same rules of thumb play the deals when they are rated, and give the hints. They use no order of the stock. */
function best(cards: Cards, at: Position, mood: () => number): Take | null {
  let found: Take | null = null
  let most = -Infinity
  for (const step of takesFrom(cards, at)) {
    const next = take(at, step)
    if (isDead(cards, next.pyramid, next.row)) continue
    // Two cards of the waste bring the pyramid nothing by themselves. On the first pass one of them may still be wanted.
    if (step.from === 'waste' && step.to === 'waste' && at.left === TURNOVERS) continue
    const kind = step.to === GONE ? 9 : !step.row ? 2 : step.pyramid ? 1 : -0.5
    const weight = kind + frees(at.pyramid, next.pyramid) + mood()
    if (weight > most) [found, most] = [step, weight]
  }
  return found
}

/** One game of the simple player, as steps. Null if it isn't won. */
function plays(cards: Cards, start: Position, chance: () => number): (Take | 'draw')[] | null {
  const path: (Take | 'draw')[] = []
  const mood = () => chance() * MOOD
  let at = start
  while (at.pyramid !== ALL) {
    const step = best(cards, at, mood)
    if (step && (step.to === GONE || chance() > OVERLOOKS)) {
      at = take(at, step)
      path.push(step)
      continue
    }
    const next = draw(cards, at)
    if (!next) return null
    if (next.turned) path.push('draw')
    at = next.at
    path.push('draw')
  }
  return path
}

function* games(table: Table, seed: number, count: number) {
  const cards = cardsOf(table)
  const start = positionOf(table)
  const next = randomSource(seed)
  const chance = () => next() / 2 ** 32
  for (let i = 0; i < count; i++) yield plays(cards, start, chance)
}

const GAMES = 200
/** How many of its games with this deal the simple player wins, from 0 to 1. Always the same for the same deal. */
export function easeOf(table: Table, seed: number, count = GAMES): number {
  let won = 0
  for (const path of games(table, seed, count)) if (path) won++
  return won / count
}

/** The same games, but only those it wins, as moves. */
export function winsOf(table: Table, seed: number, count = GAMES): Move[][] {
  const out: Move[][] = []
  for (const path of games(table, seed, count)) {
    if (!path) continue
    let { length } = table.stock!
    let waste = table.waste!.length
    out.push(path.map((step) => {
      if (step !== 'draw') {
        waste -= step.from !== 'waste' ? 0 : step.to === 'waste' ? 2 : 1
        return asMove(step)
      }
      if (length) {
        length--
        waste++
        return { from: 'stock', to: 'waste', count: 1 }
      }
      ;[length, waste] = [waste, 0]
      return { from: 'waste', to: 'stock', count: length }
    }))
  }
  return out
}

/** The best move by what the player sees. Null if nothing is left to do at all. */
export function suggest(table: Table): Move | null {
  const step = best(cardsOf(table), positionOf(table), () => 0)
  return step ? asMove(step) : rules.stockMove(table)
}
