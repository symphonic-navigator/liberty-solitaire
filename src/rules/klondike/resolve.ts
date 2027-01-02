import { applySteps, type Move, type Table } from '../../engine/table'
import { COLUMNS, klondike, type KlondikeOptions } from './rules'

/**
 * Plays the position out with one fixed routine and no choices: every card home that fits, otherwise draw.
 * Returns the moves if that wins, so what is offered is always the finished game itself. Otherwise null.
 * `turns`: how often the waste may still be turned over.
 */
export function resolve(start: Table, options: KlondikeOptions, turns = Infinity): Move[] | null {
  if (klondike.isWon(start)) return null
  const moves: Move[] = []
  let table = start
  let turned = 0
  let turnovers = 0 // of the waste, since the last card went home
  while (!klondike.isWon(table)) {
    let move: Move | null = null
    for (const pile of [...COLUMNS, 'waste']) {
      move = klondike.homeMove(table, pile, options)
      if (move) break
    }
    if (move) {
      turnovers = 0
    } else {
      move = klondike.drawMove(table, options)
      // After the second turnover every card that can come up has come up.
      if (!move || (move.to === 'stock' && (++turnovers > 1 || ++turned > turns))) return null
    }
    table = applySteps(table, klondike.steps(table, move, options)!)
    moves.push(move)
  }
  return moves
}
