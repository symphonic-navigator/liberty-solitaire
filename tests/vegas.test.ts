import { describe, expect, it } from 'vitest'
import { vegasKind } from '../src/app/games/vegas'
import { applySteps, type Move, type Table } from '../src/engine/table'
import { resolve } from '../src/rules/klondike/resolve'
import { HOUSES, klondike as k, type Draw } from '../src/rules/klondike/rules'
import { cashOf, homeOf, passesOf, turnsLeft } from '../src/rules/klondike/vegas'
import { searchEarn } from '../src/solver/earn'
import { dice, playAtRandom } from './support/plain-search'

const DRAWS: Draw[] = [1, 3]
const run = <T>(search: Generator<void, T>): T => {
  for (;;) {
    const step = search.next()
    if (step.done) return step.value
  }
}
const isTurnover = (move: Move) => move.to === 'stock'

/** The second opinion: every legal move from every position, with the turnovers counted, and no shortcuts. */
function plainly(start: Table, draw: Draw, turns: number, limit: number): 'yes' | 'no' | 'unknown' {
  const goal = homeOf(start)
  const key = (x: Table, left: number) => left + k.piles.map((p) => x[p]!.map((c) => (c.faceUp ? c.id : ~c.id)).join()).join('|')
  const seen = new Set([key(start, turns)])
  const queue = [{ table: start, turns }]
  for (let at = queue.pop(); at; at = queue.pop()) {
    for (const move of k.legalMoves(at.table, { draw })) {
      const left = at.turns - (isTurnover(move) ? 1 : 0)
      if (left < 0) continue
      const table = applySteps(at.table, k.steps(at.table, move, { draw })!)
      if (homeOf(table) > goal) return 'yes'
      const name = key(table, left)
      if (seen.has(name)) continue
      if (seen.size >= limit) return 'unknown'
      seen.add(name)
      queue.push({ table, turns: left })
    }
  }
  return 'no'
}

describe('money', () => {
  it('costs 52 and pays 5 for each card', () => {
    expect([0, 10, 11, 14, 52].map(cashOf)).toEqual([-52, -2, 3, 18, 208])
  })
  it('counts the cards at home, and only those', () => {
    const table = k.deal(1, { draw: 1 })
    expect(homeOf(table)).toBe(0)
    expect(homeOf({ ...table, sun: table.column7!.slice(0, 3), star: table.column7!.slice(3, 5) })).toBe(5)
  })
})

describe('passes', () => {
  it('one with draw 1, three with draw 3', () => expect(DRAWS.map(passesOf)).toEqual([1, 3]))
  it('are used up by turning the waste over, and by nothing else', () => {
    const turn: Move = { from: 'waste', to: 'stock', count: 24 }
    const draw: Move = { from: 'stock', to: 'waste', count: 3 }
    expect(turnsLeft(1, [])).toBe(0)
    expect(turnsLeft(3, [])).toBe(2)
    expect(turnsLeft(3, [draw, turn, draw, draw])).toBe(1)
    expect(turnsLeft(3, [turn, turn])).toBe(0)
  })
  it('the waste stays where it is once they are used up', () => {
    let table = k.deal(5, { draw: 1 })
    const kind = vegasKind(0)
    for (let i = 0; i < 24; i++) table = applySteps(table, kind.steps(table, kind.stockMove(table, 1)!, 1)!)
    const turn: Move = { from: 'waste', to: 'stock', count: 24 }
    expect(k.steps(table, turn, { draw: 1 })).not.toBeNull()
    expect(kind.steps(table, turn, 1)).toBeNull()
    expect(kind.stockMove(table, 1)).toBeNull()
    expect(kind.legalMoves(table, 1).some(isTurnover)).toBe(false)
    expect(vegasKind(1).stockMove(table, 1)).toEqual(turn)
  })
})

describe('"Finish"', () => {
  it.each(DRAWS)('draw %i: is offered only if the passes are enough', (draw) => {
    const pick = dice(5)
    const needed = new Set<number>()
    for (let i = 0; i < 2000; i++) {
      // The end of a game: the last cards lie in the stock, in any order.
      const all = Object.values(k.deal(1 + i, { draw })).flat()
      const isLast = (value: number) => value > 11 - pick(2)
      const home = Object.fromEntries(HOUSES.map((house) => [house, all.filter((c) => c.house === house).sort((a, b) => a.value - b.value).map((c) => ({ ...c, faceUp: true }))]))
      const stock = HOUSES.flatMap((house) => home[house]!.splice(home[house]!.findIndex((c) => isLast(c.value)))).map((c) => ({ ...c, faceUp: false }))
      stock.sort((a, b) => all.findIndex((c) => c.id === a.id) - all.findIndex((c) => c.id === b.id))
      const table: Table = { ...Object.fromEntries(k.piles.map((pile) => [pile, []])), ...home, stock }
      const free = resolve(table, { draw })
      if (!free) continue
      const turns = free.filter(isTurnover).length
      needed.add(turns)
      expect(resolve(table, { draw }, turns)).toEqual(free)
      expect(vegasKind(turns).finish(table, draw)).toEqual(free)
      if (turns) expect(resolve(table, { draw }, turns - 1)).toBeNull()
    }
    expect([...needed].sort()).toEqual(expect.arrayContaining(draw === 1 ? [0, 1] : [0, 1, 2]))
  })
})

describe('can one more card come home?', () => {
  it.each(DRAWS)('draw %i: agrees with a plain search that only knows the rules', { timeout: 120_000 }, (draw) => {
    const pick = dice(17)
    const count = { yes: 0, no: 0 }
    let onlyWithTurn = 0
    for (let deal = 1; deal <= 260; deal++) {
      let table = playAtRandom(k.deal(deal, { draw }), draw, 120, pick)
      // Fewer stock cards, so that both searches can finish.
      table = { ...table, stock: table.stock!.slice(0, pick(7)), waste: table.waste!.slice(0, pick(5)) }
      const answers = [0, 1, 2].map((turns) => {
        const plain = plainly(table, draw, turns, 2500)
        if (plain === 'unknown') return plain
        const found = run(searchEarn(table, { draw }, turns, 1e6))
        expect(found.answer, `deal ${deal}, ${turns} turnovers`).toBe(plain)
        count[plain]++
        return plain
      })
      if (answers[0] === 'no' && answers[1] === 'yes') onlyWithTurn++
    }
    // The comparison is worth something only if all of it came up often.
    expect(count.yes).toBeGreaterThan(100)
    expect(count.no).toBeGreaterThan(100)
    expect(onlyWithTurn).toBeGreaterThan(5)
  })

  it.each(DRAWS)('draw %i: every way consists of legal moves, keeps to the passes and ends with a card more at home', (draw) => {
    const pick = dice(29)
    let ways = 0
    for (let deal = 1; deal <= 80; deal++) {
      const start = playAtRandom(k.deal(deal, { draw }), draw, 60, pick)
      for (const turns of [0, 1, 2]) {
        for (const shortest of [true, false]) {
          const found = run(searchEarn(start, { draw }, turns, 5000, shortest))
          if (found.answer !== 'yes') continue
          ways++
          expect(found.moves.filter(isTurnover).length).toBeLessThanOrEqual(turns)
          let table = start
          for (const move of found.moves) {
            const steps = k.steps(table, move, { draw })
            expect(steps, `deal ${deal}`).not.toBeNull()
            table = applySteps(table, steps!)
          }
          expect(homeOf(table)).toBe(homeOf(start) + 1)
        }
      }
    }
    expect(ways).toBeGreaterThan(100)
  })
  it('says unknown, never no, when it has to stop early', () => {
    let blocked = 0
    for (let deal = 1; deal <= 200 && blocked < 5; deal++) {
      const table = k.deal(deal, { draw: 3 })
      if (run(searchEarn(table, { draw: 3 }, 0, 0)).answer !== 'yes') {
        blocked++
        expect(run(searchEarn(table, { draw: 3 }, 0, 0)).answer).toBe('unknown')
      }
    }
    expect(blocked).toBe(5)
  })
})
