import { describe, expect, it } from 'vitest'
import { applySteps, type Card, type House, type Move, type Table } from '../src/engine/table'
import { klondike as k, type Draw } from '../src/rules/klondike/rules'
import { canReveal } from '../src/solver/reveal'
import won from './support/won-game.json'

const houses: House[] = ['sun', 'comet', 'moon', 'star']
const c = (house: House, value: number, faceUp = true): Card => ({
  id: houses.indexOf(house) * 13 + value - 1, house, value, faceUp,
})
const down = (house: House, value: number) => c(house, value, false)
const upTo = (house: House, value: number) => Array.from({ length: value }, (_, i) => c(house, i + 1))
const t = (piles: Table): Table => ({ ...Object.fromEntries(k.piles.map((p) => [p, []])), ...piles })
const ask = (table: Table, draw: Draw = 1, limit = 1e6) => canReveal(table, { draw }, limit)

/** The second opinion: nothing but the rules of the game, every move from every position, no shortcuts. */
function plainly(table: Table, draw: Draw, limit: number): 'yes' | 'no' | 'unknown' {
  const key = (x: Table) => k.piles.map((p) => x[p]!.map((card) => (card.faceUp ? card.id : ~card.id)).join()).join('|')
  const seen = new Set([key(table)])
  const queue = [table]
  for (let at = queue.pop(); at; at = queue.pop()) {
    for (const move of k.legalMoves(at, { draw })) {
      const steps = k.steps(at, move, { draw })!
      if (steps.some((s) => s.kind === 'turn')) return 'yes'
      const next = applySteps(at, steps)
      const name = key(next)
      if (seen.has(name)) continue
      if (seen.size >= limit) return 'unknown'
      seen.add(name)
      queue.push(next)
    }
  }
  return 'no'
}

describe('can another card be turned over?', () => {
  it('yes at once', () => {
    expect(ask(t({ column1: [down('sun', 1), c('moon', 8)], column2: [c('sun', 9)] }))).toBe('yes')
  })
  it('no, when nothing fits anywhere', () => {
    expect(ask(t({ column1: [down('sun', 1), c('moon', 8)], column2: [down('sun', 2), c('moon', 9)] }))).toBe('no')
  })
  it('only by moving part of a run, to free the card beneath it for its foundation', () => {
    // The comet 5 can only go home once the moon 4 and the sun 3 have moved over to the sun 5.
    // Then the moon 6 takes the sun 5 run, and the card under it turns.
    const table = t({
      comet: upTo('comet', 4),
      column1: [c('star', 6), c('comet', 5), c('moon', 4), c('sun', 3)],
      column2: [down('star', 2), c('sun', 5)],
    })
    expect(k.steps(table, { from: 'column2', to: 'column1', count: 1 }, { draw: 1 })).toBeNull()
    const partial = table.column1!.length - 2
    expect(k.steps(table, { from: 'column1', to: 'column2', count: partial }, { draw: 1 })).not.toBeNull()
    expect(ask(table)).toBe('yes')
    // Without the half run on the move there is no way: on a sun 6 it has nowhere to go.
    expect(ask({ ...table, column2: [down('star', 2), c('sun', 6)] })).toBe('no')
  })
  it('only by taking a card back from a foundation', () => {
    const table = t({ sun: upTo('sun', 5), column1: [c('moon', 6)], column2: [down('star', 9), c('star', 4)] })
    expect(ask(table)).toBe('yes')
    expect(ask({ ...table, sun: upTo('sun', 4) })).toBe('no')
  })
  it('only with a card from deep in the stock', () => {
    const stock = [down('sun', 5), down('moon', 12), down('star', 11)]
    const table = t({ stock, column1: [c('moon', 6)], column2: [down('star', 9), c('star', 4)] })
    expect(ask(table, 1)).toBe('yes')
    expect(ask(table, 3)).toBe('yes')
    // In draw 3 the needed card stays under the others, pass after pass.
    const buried = [down('moon', 12), down('sun', 5), down('star', 11)]
    expect(ask({ ...table, stock: buried }, 1)).toBe('yes')
    expect(ask({ ...table, stock: buried }, 3)).toBe('no')
  })
  it('only by not sending a card home too early', () => {
    // Sun 5 and 6 both fit at home. But once the 6 lies on the 5, the 5 can't come back for the star 4.
    const table = t({
      sun: upTo('sun', 4), stock: [down('sun', 6), down('sun', 5)], column1: [c('moon', 6)], column2: [down('star', 9), c('star', 4)],
    })
    expect(ask(table, 1)).toBe('yes')
  })
  it('only an Architect helps on an empty column', () => {
    const table = t({ column1: [down('sun', 1), c('moon', 13)], column2: [down('sun', 2), c('moon', 12)] , column3: [down('sun', 4), c('star', 12)], column4: [down('sun', 6), c('star', 10)], column5: [down('sun', 7), c('star', 8)], column6: [down('sun', 8), c('star', 6)] })
    expect(ask(table)).toBe('yes')
    expect(ask({ ...table, column1: [down('sun', 1), c('moon', 11)] })).toBe('no')
  })
  it('says unknown, never no, when it has to stop early', () => {
    const table = t({ stock: [down('moon', 12), down('sun', 5)], column1: [c('moon', 6)], column2: [down('star', 9), c('sun', 3)] })
    expect(ask(table)).toBe('no')
    expect(ask(table, 1, 0)).toBe('unknown')
  })
  it('never says no anywhere on the way to a win', () => {
    let table = k.deal(won.deal, { draw: 1 })
    for (const move of won.moves as Move[]) {
      if (Object.values(table).flat().some((x) => !x.faceUp) ) expect(ask(table, 1, 50_000)).not.toBe('no')
      table = applySteps(table, k.steps(table, move, { draw: 1 })!)
    }
  })
})

describe('agrees with a plain search that only knows the rules', () => {
  it.each([1, 3] as Draw[])('draw %i', { timeout: 60_000 }, (draw) => {
    let x = 11
    const pick = (n: number) => (x = (x * 48271) % 2147483647) % n
    const seen = { yes: 0, no: 0 }
    for (let deal = 1; deal <= 300; deal++) {
      let table = k.deal(deal, { draw })
      // Play on at random, with a liking for the foundations; then drop stock cards, so that both searches can finish.
      for (let i = 0; i < 120; i++) {
        const moves = k.legalMoves(table, { draw })
        const home = moves.filter((m) => houses.includes(m.to as House))
        const turning = moves.filter((m) => k.steps(table, m, { draw })!.length > 1)
        const from = pick(4) && turning.length ? turning : pick(3) && home.length ? home : moves
        if (!from.length) break
        table = applySteps(table, k.steps(table, from[pick(from.length)]!, { draw })!)
      }
      const keep = pick(7)
      table = { ...table, stock: table.stock!.slice(0, keep), waste: table.waste!.slice(0, pick(5)) }
      if (!k.piles.some((p) => p.startsWith('column') && table[p]!.some((card) => !card.faceUp))) continue
      const plain = plainly(table, draw, 2500)
      if (plain === 'unknown') continue
      expect(ask(table, draw), `deal ${deal}`).toBe(plain)
      seen[plain]++
    }
    // The comparison is worth something only if both answers came up often.
    expect(seen.yes).toBeGreaterThan(30)
    expect(seen.no).toBeGreaterThan(30)
  })
})
