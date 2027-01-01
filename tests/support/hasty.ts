import { applySteps, type Move, type Table } from '../../src/engine/table'
import { klondike } from '../../src/rules/klondike/rules'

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
