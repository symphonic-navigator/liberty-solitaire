import { targetsOf } from '../../src/app/cursor'
import type { Kind } from '../../src/app/games/kind'
import { applySteps, type Move, type Table } from '../../src/engine/table'

/** All moves that a player can make who only taps: each card goes to its first place, and the stock deals. */
export function tapsOf(kind: Kind, table: Table, mode: number): Move[] {
  const legal = kind.legalMoves(table, mode)
  const draw = kind.stockMove(table, mode)
  const taps = legal.filter((m) => m.from !== 'stock' && m.to !== 'stock' && !kind.board.homes.includes(m.from)
    && targetsOf(kind, kind.board, table, legal, { pile: m.from, count: m.count })[0] === m.to)
  return draw ? [...taps, draw] : taps
}

function worthOf({ board }: Kind, table: Table, { from, to, count }: Move): number {
  if (board.homes.includes(to)) return 8
  if (from === 'stock' || to === 'stock') return board.stockBy ? 0.1 : 0.6
  const below = table[from]!.at(-count - 1)
  const moved = table[from]!.at(-count)!
  // To tear a run apart leads nowhere, and neither does a card that only changes its empty place.
  if (below?.faceUp && below.value === moved.value + 1 && below.house === moved.house) return 0.01
  const joins = table[to]!.length > 0 && board.columns.includes(to)
  return (joins ? 3 : board.stockBy ? 0.2 : 0.4) + (below && !below.faceUp ? 4 : 0) + (!below && joins ? 3 : 0)
}

/** A way by taps alone to where the game offers to finish by itself. Null if none turns up. Made tap-ways.json, which the browser tests play. */
export function tapWay(kind: Kind, deal: number, mode: number, tries = 400, chance = Math.random): Move[] | null {
  for (let i = 0; i < tries; i++) {
    let table = kind.deal(deal, mode)
    const seen = new Set<string>()
    const moves: Move[] = []
    while (moves.length < 250) {
      if (kind.finish(table, mode)) return moves
      const next = tapsOf(kind, table, mode).flatMap((move) => {
        const after = applySteps(table, kind.steps(table, move, mode)!)
        const key = JSON.stringify(Object.values(after).map((cards) => cards.map((c) => (c.faceUp ? c.id : -1))).sort())
        if (seen.has(key)) return []
        return [{ move, after, key, worth: worthOf(kind, table, move) * (0.1 + chance()) }]
      })
      if (!next.length) break
      const { move, after, key } = next.reduce((a, b) => (b.worth > a.worth ? b : a))
      seen.add(key)
      moves.push(move)
      table = after
    }
  }
  return null
}
