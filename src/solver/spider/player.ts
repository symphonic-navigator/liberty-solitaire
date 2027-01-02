import { randomSource } from '../../engine/random'
import type { Move, Table } from '../../engine/table'
import { COLUMNS, type Houses } from '../../rules/spider/rules'
import { after, letters, movesFrom, positionOf, worth } from './position'
import { asMoves, follow, type Node } from './solve'

/** How far the player strays from what looks best. */
const MOOD = 10
/** How many ways the player tries side by side, as somebody does who takes moves back. Two houses need more of that. */
const WAYS = { 1: 1, 2: 8 }
const GAMES = { 1: 100, 2: 60 }

/**
 * How many of its games with this deal a simple player wins, from 0 to 1. Always the same for the same deal. The player
 * judges by the face-up cards alone, and meets a covered one only when it turns over.
 */
export const easeOf = (table: Table, houses: Houses, seed: number): number => endsOf(table, houses, seed).length / GAMES[houses]

/** The games that the simple player wins, as moves. */
export const winsOf = (table: Table, houses: Houses, seed: number): Move[][] => endsOf(table, houses, seed).map((end) => asMoves(table, end))

function endsOf(table: Table, houses: Houses, seed: number): Node[] {
  const next = randomSource(seed)
  const mood = () => (next() / 2 ** 32) * MOOD
  return Array.from({ length: GAMES[houses] }, () => {
    const game = follow(table, { width: WAYS[houses], most: Infinity, mood })
    let step = game.next()
    while (!step.done) step = game.next()
    return step.value
  }).filter((end) => end !== null)
}

/**
 * The best move by the same rules of thumb, if it makes the table better. Each hint then leads a little further up,
 * so that hints never go around in circles.
 */
export function suggest(table: Table): Move | null {
  const at = positionOf(table, letters())
  let best: Move | null = null
  let most = worth(at)
  for (const { from, to, count } of movesFrom(at)) {
    const value = worth(after(at, from, to, count))
    if (value > most) [best, most] = [{ from: COLUMNS[from]!, to: COLUMNS[to]!, count }, value]
  }
  return best
}
