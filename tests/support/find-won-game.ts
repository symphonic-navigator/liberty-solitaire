// Finds a deal that a simple player can win and writes its moves down: pnpm dlx vite-node tests/support/find-won-game.ts
// A few rules of thumb, tried in order, with a little chance; no solver.
import { writeFileSync } from 'node:fs'
import { applySteps, type Move, type Table } from '../../src/engine/table'
import { resolve } from '../../src/rules/klondike/resolve'
import { COLUMNS, klondike as k } from '../../src/rules/klondike/rules'

const o = { draw: 1 as const }
function attempt(deal: number): { moves: Move[]; finishAt: number } | null {
  let table: Table = k.deal(deal, o)
  const moves: Move[] = []
  let idle = 0
  while (moves.length < 250) {
    const rest = resolve(table, o)
    if (rest) return { moves, finishAt: moves.length }
    const legal = k.legalMoves(table, o)
    const turnsCard = (m: Move) => k.steps(table, m, o)!.some((s) => s.kind === 'turn')
    const isColumn = (p: string) => (COLUMNS as readonly string[]).includes(p)
    const move =
      legal.find((m) => isColumn(m.from) && turnsCard(m)) ??
      legal.find((m) => !isColumn(m.to) && m.to !== 'waste' && m.to !== 'stock' && m.from !== 'stock') ??
      legal.find((m) => m.from === 'waste' && isColumn(m.to)) ??
      k.drawMove(table, o)
    if (!move) return null
    idle = move.from === 'stock' || move.to === 'stock' ? idle + 1 : 0
    if (idle > 50) return null
    table = applySteps(table, k.steps(table, move, o)!)
    moves.push(move)
  }
  return null
}

let best: { deal: number; moves: Move[] } | null = null
for (let deal = 1; deal <= 3000; deal++) {
  const game = attempt(deal)
  if (game && (!best || game.moves.length < best.moves.length)) best = { deal, moves: game.moves }
}
if (!best) throw new Error('No deal won')
writeFileSync(new URL('./won-game.json', import.meta.url), JSON.stringify({ draw: 1, ...best }) + '\n')
console.log(`Deal ${best.deal}: ${best.moves.length} moves, then the rest resolves itself`)
