import { describe, expect, it } from 'vitest'
import type { Card, House, Move, Table } from '../src/engine/table'
import { applySteps } from '../src/engine/table'
import { begin, play, undo } from '../src/engine/session'
import { klondike as k, type Draw } from '../src/rules/klondike/rules'
import { resolve } from '../src/rules/klondike/resolve'

const houses: House[] = ['sun', 'comet', 'moon', 'star']
const c = (house: House, value: number, faceUp = true): Card => ({
  id: houses.indexOf(house) * 13 + value - 1, house, value, faceUp,
})
const down = (house: House, value: number) => c(house, value, false)
const upTo = (house: House, value: number) => Array.from({ length: value }, (_, i) => c(house, i + 1))
const empty: Table = Object.fromEntries(k.piles.map((p) => [p, []]))
const t = (piles: Table): Table => ({ ...empty, ...piles })
const o = { draw: 1 as Draw }
const go = (table: Table, move: Move, draw: Draw = 1) => {
  const steps = k.steps(table, move, { draw })
  return steps && applySteps(table, steps)
}

describe('deal', () => {
  const table = k.deal(1, o)
  it('lays out seven columns and the stock', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((i) => table['column' + i]!.length)).toEqual([1, 2, 3, 4, 5, 6, 7])
    for (let i = 1; i <= 7; i++) {
      expect(table['column' + i]!.map((x) => x.faceUp)).toEqual(Array.from({ length: i }, (_, j) => j === i - 1))
    }
    expect(table.stock).toHaveLength(24)
    expect(table.stock!.every((x) => !x.faceUp)).toBe(true)
  })
  it('holds 52 different cards, and a deal number means the same deal forever', () => {
    expect(new Set(Object.values(table).flat().map((x) => x.id)).size).toBe(52)
    expect(table.column7!.map((x) => `${x.house} ${x.value}`)).toMatchInlineSnapshot(`
      [
        "sun 13",
        "star 4",
        "star 3",
        "star 8",
        "comet 13",
        "comet 2",
        "star 9",
      ]
    `)
  })
})

describe('columns', () => {
  const base = t({ column1: [down('sun', 1), c('moon', 8), c('sun', 7)], column2: [c('comet', 9)], column3: [] })
  it('takes a run in alternating colours, and turns the card below', () => {
    const after = go(base, { from: 'column1', to: 'column2', count: 2 })!
    expect(after.column2!.map((x) => x.value)).toEqual([9, 8, 7])
    expect(after.column1![0]!.faceUp).toBe(true)
  })
  it.each([
    ['same colour', t({ column1: [c('sun', 8)], column2: [c('comet', 9)] }), 1],
    ['wrong value', t({ column1: [c('moon', 7)], column2: [c('comet', 9)] }), 1],
    ['face-down card in the run', t({ column1: [down('moon', 8), c('sun', 7)], column2: [c('comet', 9)] }), 2],
    ['run out of order', t({ column1: [c('moon', 8), c('moon', 7)], column2: [c('comet', 9)] }), 2],
    ['a 12 on an empty column', t({ column1: [c('moon', 12)], column2: [] }), 1],
    ['more cards than there are', t({ column1: [c('moon', 8)], column2: [c('comet', 9)] }), 2],
    ['no cards', t({ column1: [c('moon', 8)], column2: [c('comet', 9)] }), 0],
  ])('refuses: %s', (_, table, count) => {
    expect(go(table, { from: 'column1', to: 'column2', count })).toBeNull()
  })
  it('takes an Architect on an empty column', () => {
    expect(go(t({ column1: [c('moon', 13), c('sun', 12)] }), { from: 'column1', to: 'column2', count: 2 })).not.toBeNull()
  })
  it('refuses the pile a card comes from, and piles that do not exist', () => {
    expect(go(base, { from: 'column2', to: 'column2', count: 1 })).toBeNull()
    expect(go(base, { from: 'column2', to: 'nowhere', count: 1 })).toBeNull()
  })
})

describe('foundations', () => {
  it('build up by house from the 1', () => {
    const table = t({ column1: [c('sun', 1)], column2: [c('moon', 1)], column3: [c('sun', 2)] })
    const one = go(table, { from: 'column1', to: 'sun', count: 1 })!
    expect(one.sun).toHaveLength(1)
    expect(go(one, { from: 'column3', to: 'sun', count: 1 })).not.toBeNull()
    expect(go(table, { from: 'column3', to: 'sun', count: 1 })).toBeNull()
    expect(go(table, { from: 'column2', to: 'sun', count: 1 })).toBeNull()
  })
  it('give their top card back to a column', () => {
    const table = t({ sun: upTo('sun', 5), column1: [c('moon', 6)] })
    expect(go(table, { from: 'sun', to: 'column1', count: 1 })!.column1).toHaveLength(2)
  })
  it('know the home of a card', () => {
    const table = t({ sun: upTo('sun', 5), column1: [c('sun', 6)], column2: [c('sun', 8)], waste: [c('moon', 1)] })
    expect(k.homeMove(table, 'column1', o)).toEqual({ from: 'column1', to: 'sun', count: 1 })
    expect(k.homeMove(table, 'column2', o)).toBeNull()
    expect(k.homeMove(table, 'waste', o)).toEqual({ from: 'waste', to: 'moon', count: 1 })
    expect(k.homeMove(table, 'sun', o)).toBeNull()
  })
  it('won with all 52 cards home', () => {
    expect(k.isWon(t(Object.fromEntries(houses.map((h) => [h, upTo(h, 13)]))))).toBe(true)
    expect(k.isWon(t({ sun: upTo('sun', 13) }))).toBe(false)
  })
})

describe('stock', () => {
  const stock = [down('sun', 1), down('sun', 2), down('sun', 3), down('sun', 4)]
  it('draws one', () => {
    const move = k.drawMove(t({ stock }), { draw: 1 })!
    expect(go(t({ stock }), move)!.waste).toEqual([c('sun', 4)])
  })
  it('draws three at once, the third on top, then what is left', () => {
    const first = go(t({ stock }), k.drawMove(t({ stock }), { draw: 3 })!, 3)!
    expect(first.waste!.map((x) => x.value)).toEqual([4, 3, 2])
    const second = go(first, k.drawMove(first, { draw: 3 })!, 3)!
    expect(second.waste!.map((x) => x.value)).toEqual([4, 3, 2, 1])
  })
  it('turns the waste over, and the same cards come again', () => {
    const waste = [c('sun', 4), c('sun', 3), c('sun', 2), c('sun', 1)]
    expect(go(t({ waste }), k.drawMove(t({ waste }), { draw: 3 })!, 3)!.stock).toEqual(stock)
  })
  it('has nothing to draw when both are empty', () => {
    expect(k.drawMove(empty, o)).toBeNull()
  })
  it('refuses another number of cards, and cards put back on it', () => {
    expect(go(t({ stock }), { from: 'stock', to: 'waste', count: 2 }, 3)).toBeNull()
    expect(go(t({ stock, waste: [c('moon', 1)] }), { from: 'waste', to: 'stock', count: 1 })).toBeNull()
    expect(go(t({ stock }), { from: 'stock', to: 'sun', count: 1 })).toBeNull()
  })
})

describe('auto-resolve', () => {
  // Everything home but the last cards of each house, which lie as the test wants.
  const home = { sun: upTo('sun', 12), comet: upTo('comet', 13), moon: upTo('moon', 12), star: upTo('star', 12) }
  const finish = (table: Table, draw: Draw = 1) => {
    const moves = resolve(table, { draw })
    return moves && moves.reduce((at, m) => go(at, m, draw)!, table)
  }
  it('wins with face-down cards left', () => {
    const table = t({ ...home, column1: [down('sun', 13), down('moon', 13), c('star', 13)] })
    expect(k.isWon(finish(table)!)).toBe(true)
  })
  it('is stuck when a face-down card is needed first', () => {
    const table = t({ ...home, sun: upTo('sun', 11), column1: [down('sun', 12), c('sun', 13)], column2: [c('moon', 13), c('star', 13)] })
    expect(resolve(table, o)).toBeNull()
  })
  it('draw 3: the needed card never comes up', () => {
    const stock = [down('sun', 13), down('star', 13), down('sun', 12)] // comes up as 12, star 13, 13 on top
    const table = t({ ...home, sun: upTo('sun', 11), moon: upTo('moon', 13), stock })
    expect(resolve(table, { draw: 3 })).toBeNull()
    expect(k.isWon(finish(table, 1)!)).toBe(true)
  })
  it('draw 3: needs several passes', () => {
    const stock = [down('sun', 13), down('moon', 13), down('star', 13)]
    expect(k.isWon(finish(t({ ...home, stock }), 3)!)).toBe(true)
  })
  it('works with an empty stock and cards in the waste', () => {
    const table = t({ ...home, waste: [c('moon', 13), c('sun', 13), c('star', 13)] })
    expect(k.isWon(finish(table)!)).toBe(true)
  })
  it('starts anywhere in the stock', () => {
    const table = t({ ...home, sun: upTo('sun', 11), moon: upTo('moon', 13), stock: [down('star', 13)], waste: [c('sun', 12), c('sun', 13)] })
    expect(k.isWon(finish(table)!)).toBe(true)
  })
  it('offers nothing for a won game', () => {
    expect(resolve(t({ ...home, sun: upTo('sun', 13), moon: upTo('moon', 13), star: upTo('star', 13) }), o)).toBeNull()
  })
  it('offers nothing at the start of an ordinary deal', () => {
    expect(resolve(k.deal(1, o), o)).toBeNull()
  })
})

describe('random play', () => {
  it.each([1, 3] as Draw[])('never loses or doubles a card, and undo leads back (draw %i)', (draw) => {
    let x = 7
    const pick = (n: number) => (x = (x * 48271) % 2147483647) % n
    for (let deal = 1; deal <= 40; deal++) {
      const first = k.deal(deal, { draw })
      let s = begin(first)
      for (let i = 0; i < 150; i++) {
        const moves = k.legalMoves(s.table, { draw })
        if (!moves.length) break
        const move = moves[pick(moves.length)]!
        s = play(s, move, k.steps(s.table, move, { draw })!)
        const all = Object.values(s.table).flat()
        expect(all.length).toBe(52)
        expect(new Set(all.map((c) => c.id)).size).toBe(52)
        for (let n = 1; n <= 7; n++) expect(s.table['column' + n]!.at(-1)?.faceUp ?? true).toBe(true)
      }
      while (s.at > 0) s = undo(s)
      expect(s.table).toEqual(first)
    }
  })
})
