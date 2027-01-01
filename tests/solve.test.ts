import { describe, expect, it } from 'vitest'
import { applySteps, type Move, type Table } from '../src/engine/table'
import { klondike as k, type Draw } from '../src/rules/klondike/rules'
import { solve } from '../src/solver/solve'
import { playByHints } from './support/hasty'
import { dice, plainly, playAtRandom, smallDeal } from './support/plain-search'

const playOut = (table: Table, moves: readonly Move[], draw: Draw) =>
  moves.reduce((at, move) => applySteps(at, k.steps(at, move, { draw })!), table)

const UNWINNABLE = 8

describe('can this deal be won?', () => {
  it.each([1, 3] as Draw[])('draw %i: every yes comes with moves that the rules accept up to the win', (draw) => {
    const count = { yes: 0, no: 0, unknown: 0 }
    for (let deal = 1; deal <= 60; deal++) {
      const table = k.deal(deal, { draw })
      const solution = solve(table, { draw }, 20_000)
      count[solution.answer]++
      if (solution.answer === 'yes') expect(k.isWon(playOut(table, solution.moves, draw)), `deal ${deal}`).toBe(true)
    }
    expect(count.yes).toBeGreaterThan(30)
  })
  it('never says no where a way to the win is known', () => {
    for (const draw of [1, 3] as Draw[])
      for (let deal = 100; deal <= 112; deal++) {
        let table = k.deal(deal, { draw })
        const solution = solve(table, { draw }, 20_000)
        if (solution.answer !== 'yes') continue
        for (const move of solution.moves) {
          table = applySteps(table, k.steps(table, move, { draw })!)
          if (move.to !== 'waste') expect(solve(table, { draw }, 2000).answer, `deal ${deal}`).not.toBe('no')
        }
      }
  })
  it('says unknown, never no, when it has to stop early', () => {
    const table = k.deal(1, { draw: 1 })
    expect(solve(table, { draw: 1 }, 1e6).answer).toBe('yes')
    expect(solve(table, { draw: 1 }, 5).answer).toBe('unknown')
  })
  it('takes an Architect back from his foundation to an empty column', () => {
    // Draw 3 brings up only the comet 12, with the comet 11 beneath it. The 12 has to wait on a black Architect.
    const all = Object.values(k.deal(1, { draw: 3 })).flat()
    const cards = (house: string, from: number, to: number, faceUp = true) =>
      all.filter((c) => c.house === house && c.value >= from && c.value <= to).sort((a, b) => a.value - b.value).map((c) => ({ ...c, faceUp }))
    const table: Table = {
      ...Object.fromEntries(k.piles.map((pile) => [pile, []])),
      sun: cards('sun', 1, 13), moon: cards('moon', 1, 13), star: cards('star', 1, 13), comet: cards('comet', 1, 10),
      column7: cards('comet', 13, 13), stock: cards('comet', 11, 12, false).reverse(),
    }
    const solution = solve(table, { draw: 3 }, 1000)
    expect(solution.answer).toBe('yes')
    if (solution.answer === 'yes') expect(k.isWon(playOut(table, solution.moves, 3))).toBe(true)
  })
  it('knows a deal that cannot be won', () => {
    expect(solve(k.deal(UNWINNABLE, { draw: 3 }), { draw: 3 }, 50_000).answer).toBe('no')
  })
})

describe('agrees with a plain search that only knows the rules', () => {
  const compare = (table: Table, draw: Draw, limit: number, name: string) => {
    const plain = plainly(table, draw, limit, k.isWon)
    if (plain === 'unknown') return plain
    const own = solve(table, { draw }, 1e6)
    expect(own.answer, name).toBe(plain)
    if (own.answer === 'yes') expect(k.isWon(playOut(table, own.moves, draw)), name).toBe(true)
    return plain
  }
  // A yes is proved by its moves. What could go wrong is a false no, so the many winnable positions are what counts here.
  it.each([1, 3] as Draw[])('draw %i: at the end of games', { timeout: 120_000 }, (draw) => {
    const pick = dice(5)
    const seen = { yes: 0, no: 0, unknown: 0 }
    for (let i = 0; i < 1000; i++) seen[compare(smallDeal(pick), draw, 1000, `small deal ${i}`)]++
    expect(seen.yes).toBeGreaterThan(500)
    expect(seen.no).toBeGreaterThan(5)
  })
  it('draw 3: with every card face up and the stock in the way', { timeout: 60_000 }, () => {
    const seen = { yes: 0, no: 0, unknown: 0 }
    for (let deal = 1; deal <= 2500; deal++) {
      const { table } = playByHints(deal, 3)
      if (k.isWon(table) || Object.entries(table).some(([pile, cards]) => pile.startsWith('column') && cards.some((c) => !c.faceUp))) continue
      seen[compare(table, 3, 6000, `deal ${deal}`)]++
    }
    expect(seen.yes).toBeGreaterThan(20)
  })
  it.each([1, 3] as Draw[])('draw %i: in the middle of games', { timeout: 120_000 }, (draw) => {
    const pick = dice(7)
    const seen = { yes: 0, no: 0, unknown: 0 }
    for (let deal = 1; deal <= 160; deal++) {
      // Half the positions come from random play, the others from a way to the win that is left for some random moves.
      const start = k.deal(deal, { draw })
      const way = deal % 2 === 0 ? solve(start, { draw }, 5000) : null
      const table = way?.answer === 'yes'
        ? playAtRandom(playOut(start, way.moves.slice(0, -40 - pick(60)), draw), draw, 1 + pick(12), pick)
        : playAtRandom(start, draw, 60 + pick(150), pick)
      if (!k.isWon(table)) seen[compare(table, draw, 2500, `deal ${deal}`)]++
    }
    expect(seen.yes).toBeGreaterThan(20)
    expect(seen.no).toBeGreaterThan(3)
  })
})
