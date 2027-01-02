import type { Move, Table } from '../../engine/table'
import { HOUSES, type Draw } from './rules'

/** In dollars. A game costs one for each card, and every card at home pays five. */
export const ANTE = 52
export const PAY = 5

/** What a game has brought so far. */
export const cashOf = (home: number) => home * PAY - ANTE
export const homeOf = (table: Table) => HOUSES.reduce((sum, house) => sum + table[house]!.length, 0)

/** How many times the stock may be gone through. */
export const passesOf = (draw: Draw) => (draw === 3 ? 3 : 1)

/** How many times the waste can still be turned over after these moves. */
export const turnsLeft = (draw: Draw, played: readonly Move[]) =>
  Math.max(0, passesOf(draw) - 1 - played.filter((move) => move.to === 'stock').length)
