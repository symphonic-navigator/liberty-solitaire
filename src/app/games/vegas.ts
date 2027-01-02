import type { Move } from '../../engine/table'
import { resolve } from '../../rules/klondike/resolve'
import type { Draw } from '../../rules/klondike/rules'
import { searchEarn, searchEarning } from '../../solver/earn'
import type { Kind } from './kind'
import { klondikeKind } from './klondike'

const options = (mode: number) => ({ draw: mode as Draw })
const isTurnover = (move: Move) => move.to === 'stock'

/**
 * Klondike when the waste can be turned over only so many more times. Everything here that looks ahead keeps to that, and a way on
 * is a way to one more card at home, because every card pays.
 */
export const vegasKind = (turns: number): Kind => {
  const may = (move: Move | null) => (move && isTurnover(move) && !turns ? null : move)
  return {
    ...klondikeKind,
    steps: (table, move, mode) => may(move) && klondikeKind.steps(table, move, mode),
    legalMoves: (table, mode) => klondikeKind.legalMoves(table, mode).filter(may),
    stockMove: (table, mode) => may(klondikeKind.stockMove(table, mode)),
    finish: (table, mode) => resolve(table, options(mode), turns),
    suggest: (table, mode, played) => may(klondikeKind.suggest(table, mode, played)),
    searchWay: (table, mode, limit) => searchEarning(table, options(mode), turns, limit),
    searchWayOn: (table, mode, limit) => searchEarn(table, options(mode), turns, limit),
  }
}
