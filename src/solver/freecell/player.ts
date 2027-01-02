import { randomSource } from '../../engine/random'
import type { Move, Table } from '../../engine/table'
import { after, asMove, asMoves, distance, nameOf, positionOf, stepsFrom, type Position, type Step } from './solve'

/** How far the player strays from what looks best. */
const MOOD = 3
/** How often a move is taken back before the player gives up. */
const UNDOS = 100
/** Nobody shifts cards about for ever. */
const PATIENCE = 300

/** What looks best one move ahead, among the positions that the game hasn't been in. */
function best(at: Position, seen: ReadonlySet<string>, mood: () => number): { step: Step; next: Position } | null {
  let found: { step: Step; next: Position } | null = null
  let least = Infinity
  for (const step of stepsFrom(at)) {
    const next = after(at, step)
    const far = distance(next) + mood()
    if (far < least && !seen.has(nameOf(next))) [found, least] = [{ step, next }, far]
  }
  return found
}

/** One game of the simple player, and how it was won. The player takes a move back whenever nothing new is left to try. */
function plays(start: Position, mood: () => number): Step[] | null {
  const seen = new Set([nameOf(start)])
  const path: { at: Position; step: Step | null }[] = [{ at: start, step: null }]
  let undos = 0
  for (let moves = 0; moves < PATIENCE; moves++) {
    const { at } = path.at(-1)!
    if (at.home.every((count) => count === 13)) return path.flatMap(({ step }) => step ?? [])
    const found = best(at, seen, mood)
    if (found) {
      seen.add(nameOf(found.next))
      path.push({ at: found.next, step: found.step })
    } else if (path.length < 2 || ++undos > UNDOS) return null
    else path.pop()
  }
  return null
}

/** How many of its games with this deal the simple player wins, from 0 to 1. Always the same for the same deal. */
export const easeOf = (table: Table, seed: number, games = 100): number => pathsOf(table, seed, games).length / games

/** The games that the simple player wins, as moves. */
export const winsOf = (table: Table, seed: number, games = 100): Move[][] => pathsOf(table, seed, games).map((path) => asMoves(table, path))

function pathsOf(table: Table, seed: number, games: number): Step[][] {
  const start = positionOf(table)
  const next = randomSource(seed)
  const mood = () => (next() / 2 ** 32) * MOOD
  return Array.from({ length: games }, () => plays(start, mood)).filter((path) => path !== null)
}

/** The best move by the same rules of thumb. Null if there is none at all. */
export function suggest(table: Table): Move | null {
  const at = positionOf(table)
  const step = best(at, new Set([nameOf(at)]), () => 0)?.step
  return step ? asMove(table, step) : null
}
