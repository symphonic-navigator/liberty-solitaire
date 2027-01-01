import { describe, expect, it } from 'vitest'
import { freecellDeals, rate } from '../src/app/deals/freecell'
import list from '../src/app/deals/freecell.json'
import { LEVELS } from '../src/app/deals/list'
import { applySteps, invertSteps, type Card, type House, type Move, type Table } from '../src/engine/table'
import { COLUMNS, freecell as f, HOUSES } from '../src/rules/freecell/rules'
import { suggest } from '../src/solver/freecell/player'
import { solve } from '../src/solver/freecell/solve'
import { plainly, smallDeal } from './support/plain-freecell'
import { dice } from './support/plain-search'

const card = (house: House, value: number): Card => ({ id: HOUSES.indexOf(house) * 13 + value - 1, house, value, faceUp: true })
const table = (piles: Record<string, Card[]>): Table => ({ ...Object.fromEntries(f.piles.map((p) => [p, []])), ...piles })
const full = { cell1: [card('sun', 13)], cell2: [card('comet', 13)], cell3: [card('moon', 13)], cell4: [card('star', 13)] }
/** No empty column: the unused ones hold cards that nobody asks about. */
const filled = (piles: Record<string, Card[]>) => table({ ...Object.fromEntries(COLUMNS.map((c, i) => [c, [card('moon', 1 + i)]])), ...piles })

describe('the deal', () => {
  it('has 52 cards face up, seven in four columns and six in the others', () => {
    const t = f.deal(7)
    expect(COLUMNS.map((c) => t[c]!.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6])
    const all = Object.values(t).flat()
    expect(new Set(all.map((c) => c.id)).size).toBe(52)
    expect(all.every((c) => c.faceUp)).toBe(true)
  })
  it('is the same for the same number, for ever', () => {
    expect(f.deal(1).column1!.map((c) => `${c.house} ${c.value}`)).toMatchInlineSnapshot(`
      [
        "sun 9",
        "star 13",
        "moon 10",
        "star 9",
        "star 10",
        "moon 7",
        "moon 11",
      ]
    `)
  })
})

describe('moves', () => {
  it('a cell holds any one card', () => {
    const t = filled({ column1: [card('sun', 9)], column2: [card('star', 2)], cell1: [card('comet', 4)] })
    expect(f.steps(t, { from: 'column1', to: 'cell2', count: 1 })).not.toBeNull()
    expect(f.steps(t, { from: 'column1', to: 'cell1', count: 1 })).toBeNull()
  })
  it('columns go down in turns of colour, and take any card when empty', () => {
    const t = filled({ column1: [card('sun', 6)], column2: [card('star', 7)], column3: [card('comet', 7)], column4: [] })
    const to = (pile: string) => f.steps(t, { from: 'column1', to: pile, count: 1 })
    expect(to('column2')).not.toBeNull()
    expect(to('column3')).toBeNull()
    expect(to('column4')).not.toBeNull()
  })
  it('a card at home stays there', () => {
    const t = filled({ sun: [card('sun', 1)], column1: [card('star', 2)] })
    expect(f.steps(t, { from: 'sun', to: 'column1', count: 1 })).toBeNull()
  })
  const run = [card('sun', 9), card('star', 8), card('comet', 7), card('moon', 6), card('sun', 5), card('star', 4)]
  it.each([
    ['all cells full', { ...full }, 1],
    ['one empty cell', { ...full, cell1: [] }, 2],
    ['four empty cells', {}, 5],
    ['two empty cells and an empty column', { ...full, cell1: [], cell2: [], column5: [] }, 6],
  ])('a run as long as the room allows: %s', (_, piles, most) => {
    const t = filled({ column1: run, ...piles })
    for (let count = 1; count <= 6; count++) {
      const under = run[6 - count]!
      const target = card(under.house === 'sun' || under.house === 'comet' ? 'moon' : 'comet', under.value + 1)
      const at = { ...t, column2: [target] }
      expect(f.steps(at, { from: 'column1', to: 'column2', count }) !== null, `${count} cards`).toBe(count <= most)
      expect(f.canLift(at, 'column1', count)).toBe(count <= most)
    }
  })
  it('an empty target column gives no extra room', () => {
    const t = filled({ column1: [card('moon', 12), ...run], ...full, cell1: [], column5: [] })
    expect(f.steps(t, { from: 'column1', to: 'column5', count: 2 })).not.toBeNull()
    expect(f.steps(t, { from: 'column1', to: 'column5', count: 3 })).toBeNull()
  })
  it('legal moves are exactly those that the rules accept, and each can be undone', () => {
    const pick = dice(5)
    for (let deal = 1; deal <= 15; deal++) {
      let t: Table = f.deal(deal)
      for (let i = 0; i < 40; i++) {
        const legal = f.legalMoves(t)
        const names = new Set(legal.map((m) => JSON.stringify(m)))
        expect(names.size).toBe(legal.length)
        for (const from of f.piles) for (const to of f.piles) for (let count = 1; count <= 5; count++)
          expect(f.steps(t, { from, to, count }) !== null).toBe(names.has(JSON.stringify({ from, to, count })))
        if (!legal.length) break
        const steps = f.steps(t, legal[pick(legal.length)]!)!
        const next = applySteps(t, steps)
        expect(applySteps(next, invertSteps(steps))).toEqual(t)
        t = next
      }
    }
  })
})

describe('the solver', () => {
  it('wins by moves that the rules accept', () => {
    for (let deal = 1; deal <= 40; deal++) {
      const solution = solve(f.deal(deal), 100_000)
      if (solution.answer !== 'yes') continue
      const end = solution.moves.reduce((t: Table, m: Move) => applySteps(t, f.steps(t, m)!), f.deal(deal))
      expect(f.isWon(end)).toBe(true)
    }
  })
  it('never disagrees with a plain search that uses only the rules', { timeout: 60_000 }, () => {
    const pick = dice(11)
    const count = { yes: 0, no: 0, unknown: 0 }
    for (let i = 0; i < 400; i++) {
      const t = smallDeal(pick)
      const plain = plainly(t, 15_000)
      count[plain]++
      if (plain !== 'unknown') expect(solve(t, 100_000).answer, `table ${i}`).toBe(plain)
    }
    expect(count.yes).toBeGreaterThan(50)
    expect(count.no, JSON.stringify(count)).toBeGreaterThan(50)
  })
  it('offers to finish only what wins by itself', () => {
    const solution = solve(f.deal(1), 100_000)
    if (solution.answer !== 'yes') throw new Error('Deal 1 should be won')
    let t: Table = f.deal(1)
    expect(f.resolve(t)).toBeNull()
    for (const move of solution.moves.slice(0, -4)) t = applySteps(t, f.steps(t, move)!)
    const rest = f.resolve(t)!
    expect(f.isWon(rest.reduce((at, m) => applySteps(at, f.steps(at, m)!), t))).toBe(true)
  })
  it('suggests a legal move wherever there is one', () => {
    for (let deal = 1; deal <= 20; deal++) {
      const t = f.deal(deal)
      expect(f.steps(t, suggest(t)!)).not.toBeNull()
    }
  })
})

describe('the list of deals', () => {
  const numbers = (gaps: number[]) => gaps.map((_, i) => gaps.slice(0, i + 1).reduce((a, b) => a + b, 0))
  it('holds 3,000 for each level, no number twice, and every one can be won', () => {
    const all = LEVELS.flatMap((level) => numbers(list[1].levels[level].winnable))
    expect(new Set(all).size).toBe(9000)
    for (const level of LEVELS) expect(freecellDeals.oddsOf(1, level)).toBeNull()
    expect(freecellDeals.verdictOf(all[0]!, 1)).toBe('yes')
  })
  it('tells the truth: samples solved and measured again', { timeout: 60_000 }, () => {
    const pick = dice(4)
    for (const level of LEVELS) {
      const all = numbers(list[1].levels[level].winnable)
      for (let i = 0; i < 12; i++) {
        const deal = all[pick(all.length)]!
        expect(solve(f.deal(deal), 100_000).answer).toBe('yes')
        expect(rate(deal), `deal ${deal}`).toBe(level)
      }
    }
  })
})
