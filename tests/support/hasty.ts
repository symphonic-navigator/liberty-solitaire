import { applySteps, type Move, type Table } from '../../src/engine/table'
import { klondike, type Draw } from '../../src/rules/klondike/rules'
import { suggest } from '../../src/solver/player'

/** With this deal the hasty player below ends where no card can be turned over any more. */
export const LOST_DEAL = 22
const options = { draw: 1 as const }

/** Turns cards over, sends everything home, plays every card from the waste as soon as it fits; else draws. */
export function playHastily(deal: number): Move[] {
  let table: Table = klondike.deal(deal, options)
  const out: Move[] = []
  for (let idle = 0; idle < 60; ) {
    const moves = klondike.legalMoves(table, options)
    const move =
      moves.find((m) => klondike.steps(table, m, options)!.length > 1) ??
      moves.find((m) => ['sun', 'comet', 'moon', 'star'].includes(m.to)) ??
      moves.find((m) => m.from === 'waste' && m.to !== 'stock') ??
      klondike.drawMove(table, options)
    if (!move) break
    idle = move.from === 'stock' || move.to === 'stock' ? idle + 1 : 0
    table = applySteps(table, klondike.steps(table, move, options)!)
    out.push(move)
  }
  return out
}

/** In draw 3, whoever plays this deal by the game's own hints turns every card over and still can't win. */
export const BLOCKED_DEAL = 14

/** Takes every hint and draws when there is none, until two whole passes brought nothing. */
export function playByHints(deal: number, draw: Draw): { readonly table: Table; readonly moves: Move[] } {
  let table: Table = klondike.deal(deal, { draw })
  const moves: Move[] = []
  for (let turnovers = 0; turnovers < 3 && moves.length < 1000; ) {
    const hint = suggest(table)
    const move = hint ?? klondike.drawMove(table, { draw })
    if (!move) break
    turnovers = hint ? 0 : turnovers + (move.to === 'stock' ? 1 : 0)
    table = applySteps(table, klondike.steps(table, move, { draw })!)
    moves.push(move)
  }
  return { table, moves }
}
