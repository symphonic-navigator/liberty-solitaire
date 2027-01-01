import { applySteps, type Card, type Table } from '../../src/engine/table'
import { freecell as f, HOUSES } from '../../src/rules/freecell/rules'

/** The second opinion: nothing but the rules, every move from every position, no shortcuts but that piles may be swapped. */
export function plainly(table: Table, limit: number): 'yes' | 'no' | 'unknown' {
  const ids = (cards: readonly Card[]) => cards.map((card) => card.id).join()
  const key = (x: Table) => ['cell', 'column'].map((kind) => f.piles.filter((p) => p.startsWith(kind)).map((p) => ids(x[p]!)).sort().join('|')).join('/')
  const seen = new Set([key(table)])
  const queue = [table]
  for (let at = queue.pop(); at; at = queue.pop()) {
    if (f.isWon(at)) return 'yes'
    const isHome = (pile: string) => (HOUSES as readonly string[]).includes(pile)
    for (const move of f.legalMoves(at).sort((a, b) => Number(isHome(a.to)) - Number(isHome(b.to)))) {
      const next = applySteps(at, f.steps(at, move)!)
      const name = key(next)
      if (seen.has(name)) continue
      if (seen.size >= limit) return 'unknown'
      seen.add(name)
      queue.push(next)
    }
  }
  return 'no'
}

/** The middle of a game as it might be, small and tight enough for the plain search: the cells hold high cards. */
export function smallDeal(pick: (n: number) => number): Table {
  const deck = Object.values(f.deal(1)).flat()
  const home = HOUSES.map(() => 1 + pick(8))
  const table: Record<string, Card[]> = Object.fromEntries(f.piles.map((pile) => [pile, []]))
  HOUSES.forEach((house, h) => {
    table[house] = deck.filter((card) => card.house === house && card.value <= home[h]!).sort((a, b) => a.value - b.value)
  })
  const rest = deck.filter((card) => card.value > home[HOUSES.indexOf(card.house)]!)
  for (let i = rest.length - 1; i > 0; i--) {
    const j = pick(i + 1)
    ;[rest[i], rest[j]] = [rest[j]!, rest[i]!]
  }
  const high = rest.toSorted((a, b) => b.value - a.value)
  for (let cell = 1; cell <= 4; cell++) table[`cell${cell}`] = rest.splice(rest.indexOf(high[cell - 1]!), 1)
  rest.forEach((card, i) => table[`column${i < 8 ? i + 1 : 1 + pick(8)}`]!.push(card))
  return table
}
