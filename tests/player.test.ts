import { describe, expect, it } from 'vitest'
import { applySteps, type Card, type House, type Table } from '../src/engine/table'
import { klondike as k, type Draw } from '../src/rules/klondike/rules'
import { easeOf, suggest } from '../src/solver/player'
import { solve } from '../src/solver/solve'

const houses: House[] = ['sun', 'comet', 'moon', 'star']
const c = (house: House, value: number, faceUp = true): Card => ({ id: houses.indexOf(house) * 13 + value - 1, house, value, faceUp })
const down = (house: House, value: number) => c(house, value, false)
const t = (piles: Table): Table => ({ ...Object.fromEntries(k.piles.map((p) => [p, []])), ...piles })

describe('the simple player', () => {
  it('gives the same deal the same value every time, between 0 and 1', () => {
    const table = k.deal(7, { draw: 1 })
    const ease = easeOf(table, { draw: 1 }, 7)
    expect(ease).toBe(easeOf(table, { draw: 1 }, 7))
    expect(ease).toBeGreaterThanOrEqual(0)
    expect(ease).toBeLessThanOrEqual(1)
  })
  it('tells deals apart', () => {
    const all = Array.from({ length: 40 }, (_, i) => easeOf(k.deal(i + 1, { draw: 1 }), { draw: 1 }, i + 1, 100))
    expect(Math.min(...all)).toBeLessThan(0.1)
    expect(Math.max(...all)).toBeGreaterThan(0.8)
  })
  it.each([1, 3] as Draw[])('draw %i: never wins a deal that the solver calls unwinnable', (draw) => {
    for (let deal = 1; deal <= 120; deal++) {
      const table = k.deal(deal, { draw })
      if (easeOf(table, { draw }, deal, 20) > 0) expect(solve(table, { draw }, 3000).answer, `deal ${deal}`).not.toBe('no')
    }
  })
})

describe('a hint', () => {
  it('is always a legal move, and following hints never goes in circles', () => {
    for (let deal = 1; deal <= 60; deal++) {
      let table = k.deal(deal, { draw: 1 })
      let moves = 0
      for (let draws = 0; draws < 60; ) {
        const move = suggest(table) ?? k.drawMove(table, { draw: 1 })
        if (!move) break
        draws = move.from === 'stock' || move.to === 'stock' ? draws + 1 : 0
        const steps = k.steps(table, move, { draw: 1 })
        expect(steps, `deal ${deal}`).not.toBeNull()
        table = applySteps(table, steps!)
        expect(++moves).toBeLessThan(3000)
      }
    }
  })
  it('does not depend on any face-down card', () => {
    for (let deal = 1; deal <= 60; deal++) {
      const table = k.deal(deal, { draw: 1 })
      // The face-down cards change places; everything in sight stays.
      const hidden = Object.values(table).flat().filter((card) => !card.faceUp).reverse()
      const other = Object.fromEntries(Object.entries(table).map(([pile, cards]) => [pile, cards.map((card) => (card.faceUp ? card : hidden.pop()!))]))
      expect(suggest(other)).toEqual(suggest(table))
    }
  })
  it('turns over a card rather than shuffling on', () => {
    expect(suggest(t({ column1: [down('sun', 1), c('moon', 8)], column2: [c('sun', 9)], waste: [c('star', 8)] })))
      .toEqual({ from: 'column1', to: 'column2', count: 1 })
  })
  it('is silent when nothing useful is in sight', () => {
    expect(suggest(t({ column1: [down('sun', 1), c('moon', 8)], column2: [c('sun', 4)] }))).toBeNull()
  })
})
