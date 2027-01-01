import { applySteps, type Card, type Move, type Step, type Table } from '../../src/engine/table'
import { klondike as k, type Draw } from '../../src/rules/klondike/rules'

const isHome = (pile: string) => ['sun', 'comet', 'moon', 'star'].includes(pile)

/** The second opinion: nothing but the rules of the game, every move from every position, no shortcuts. */
export function plainly(table: Table, draw: Draw, limit: number, reached: (after: Table, steps: readonly Step[]) => boolean): 'yes' | 'no' | 'unknown' {
  const key = (x: Table) => k.piles.map((p) => x[p]!.map((card) => (card.faceUp ? card.id : ~card.id)).join()).join('|')
  const seen = new Set([key(table)])
  const queue = [table]
  for (let at = queue.pop(); at; at = queue.pop()) {
    // The promising ones come last, as they are looked at first. That changes how soon an answer comes, never which one.
    const hope = (m: Move) => (isHome(m.to) ? 4 : isHome(m.from) ? 0 : m.from === 'waste' && m.to !== 'stock' ? 3 : m.to === 'waste' || m.to === 'stock' ? 2 : 1)
    for (const move of k.legalMoves(at, { draw }).sort((a, b) => hope(a) - hope(b))) {
      const steps = k.steps(at, move, { draw })!
      const next = applySteps(at, steps)
      if (reached(next, steps)) return 'yes'
      const name = key(next)
      if (seen.has(name)) continue
      if (seen.size >= limit) return 'unknown'
      seen.add(name)
      queue.push(next)
    }
  }
  return 'no'
}

/** Plays on at random from a deal, with a liking for turning cards over and for the foundations. */
export function playAtRandom(table: Table, draw: Draw, moves: number, pick: (n: number) => number): Table {
  for (let i = 0; i < moves; i++) {
    const legal = k.legalMoves(table, { draw })
    const home = legal.filter((m) => isHome(m.to))
    const turning = legal.filter((m) => k.steps(table, m, { draw })!.length > 1)
    const from = pick(4) && turning.length ? turning : pick(3) && home.length ? home : legal
    if (!from.length) break
    table = applySteps(table, k.steps(table, from[pick(from.length)]!, { draw })!)
  }
  return table
}

export const dice = (x: number) => (n: number) => (x = (x * 48271) % 2147483647) % n

/** The end of a game as it might be: some cards at home, the rest dealt anew. Small enough for the plain search. */
export function smallDeal(pick: (n: number) => number): Table {
  const deck = Object.values(k.deal(1, { draw: 1 })).flat()
  const houses = ['sun', 'comet', 'moon', 'star']
  const home = houses.map(() => 6 + pick(6))
  const table: Record<string, Card[]> = Object.fromEntries(k.piles.map((pile) => [pile, []]))
  houses.forEach((house, h) => {
    table[house] = deck.filter((card) => card.house === house && card.value <= home[h]!).sort((a, b) => a.value - b.value).map((card) => ({ ...card, faceUp: true }))
  })
  const rest = deck.filter((card) => card.value > home[houses.indexOf(card.house)]!)
  for (let i = rest.length - 1; i > 0; i--) {
    const j = pick(i + 1)
    ;[rest[i], rest[j]] = [rest[j]!, rest[i]!]
  }
  const columns = 2 + pick(4)
  for (let column = 8 - columns; column <= 7; column++) table[`column${column}`] = rest.splice(0, 1 + pick(column)).map((card, i, all) => ({ ...card, faceUp: i === all.length - 1 }))
  table.stock = rest.map((card) => ({ ...card, faceUp: false }))
  return table
}
