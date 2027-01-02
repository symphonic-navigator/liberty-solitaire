import { targetsOf } from '../../src/app/cursor'
import { handed, type Kind } from '../../src/app/games/kind'
import { randomSource } from '../../src/engine/random'
import { applySteps, type Move, type Table } from '../../src/engine/table'

export interface Click { readonly table: Table; readonly move: Move; readonly after: Table }

/** Everything that one click can do: each run goes to one place only, which the game chooses. */
export function clicksOf(kind: Kind, table: Table, mode: number, leftHanded: boolean): Move[] {
  const legal = kind.legalMoves(table, mode)
  const board = handed(kind.board, leftHanded)
  return legal.filter((m) => m.from === 'stock' || m.to === 'stock'
    || (!board.homes.includes(m.from) && targetsOf(kind, board, table, legal, { pile: m.from, count: m.count })[0] === m.to))
}

/** Plays like somebody who only clicks, up to where the game offers to finish. Null if that leads nowhere. */
export function winByClicks(kind: Kind, deal: number, seed: number, leftHanded = false, most = 260): Click[] | null {
  const random = randomSource(seed)
  const made: Click[] = []
  const seen = new Set<string>()
  let table = kind.deal(deal, kind.modes[0]!)
  while (made.length < most) {
    if (kind.finish(table, 1)) return made
    const ways = clicksOf(kind, table, 1, leftHanded).map((move) => ({ table, move, after: applySteps(table, kind.steps(table, move, 1)!) })).filter(({ after }) => !seen.has(JSON.stringify(after)))
    // What the game itself would advise, if a click does that.
    const advice = kind.suggest(table, 1, made.map(({ move }) => move))
    const isAdvice = ({ move }: Click) => !!advice && move.from === advice.from && move.to === advice.to && move.count === advice.count
    const value = ({ move, table, after }: Click) =>
      (kind.board.homes.includes(move.to) ? 6 : 0) + (after[move.from]?.at(-1)?.faceUp && !table[move.from]?.at(-move.count - 1)?.faceUp ? 8 : 0)
      + (move.from === 'waste' ? 3 : 0) - (move.from === 'stock' ? 4 : 0) - (move.to.startsWith('cell') ? 4 : 0) + (random() % 1000) / 250
    const best = (kind.id === 'spider' && ways.find(isAdvice)) || ways.toSorted((a, b) => value(b) - value(a))[0]
    if (!best) return null
    made.push(best)
    table = best.after
    seen.add(JSON.stringify(table))
  }
  return null
}

/** The first game that can be won by clicks alone. */
export function firstWinByClicks(kind: Kind, leftHanded: boolean): { deal: number; clicks: Click[] } {
  for (let deal = 1; deal < 100; deal++)
    for (let seed = 1; seed < 6; seed++) {
      const clicks = winByClicks(kind, deal, seed, leftHanded)
      if (clicks) return { deal, clicks }
    }
  throw new Error(`No win by clicks in ${kind.name}`)
}
