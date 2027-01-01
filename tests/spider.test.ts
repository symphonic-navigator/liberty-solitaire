import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/app/deals/list'
import { rate, spiderDeals } from '../src/app/deals/spider'
import list from '../src/app/deals/spider.json'
import { lesson } from '../src/app/games/lessons'
import { applySteps, type Move, type Table } from '../src/engine/table'
import { COLUMNS, housesOf, runOf, spider as s, TOWERS, type Houses } from '../src/rules/spider/rules'
import { searchWayOn, solve } from '../src/solver/spider/solve'
import { dice } from './support/plain-search'

const BOTH: Houses[] = [1, 2]
/** A table in words, with a card that nobody asks about in each other column. */
const tableOf = (columns: string[], others: Record<string, string> = {}) =>
  lesson(s.piles, Array.from({ length: 10 }, (_, i) => columns[i] ?? 'comet 13, comet 9'), others).table
const play = (t: Table, move: Move) => applySteps(t, s.steps(t, move)!)
const can = (t: Table, from: number, to: number, count = 1) => s.steps(t, { from: `column${from}`, to: `column${to}`, count }) !== null
const run = (from: number, to: number, house = 'star') => Array.from({ length: from - to + 1 }, (_, i) => `${house} ${from - i}`).join(', ')
const all = <T, R>(search: Generator<T, R>): R => { for (;;) { const step = search.next(); if (step.done) return step.value } }

describe('the deal', () => {
  it.each(BOTH)('with %i: 104 cards, 54 of them in ten columns with one face up each', (houses) => {
    for (let deal = 0; deal < 8; deal++) {
      const t = s.deal(deal, { houses })
      expect(COLUMNS.map((c) => t[c]!.length)).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5])
      for (const c of COLUMNS) expect(t[c]!.map((x) => x.faceUp)).toEqual(t[c]!.map((_, i, a) => i === a.length - 1))
      expect(t.stock).toHaveLength(50)
      const cards = Object.values(t).flat()
      expect(new Set(cards.map((c) => c.id)).size).toBe(104)
      const own = housesOf(deal, { houses })
      expect(new Set(cards.map((c) => c.house))).toEqual(new Set(own))
      for (const house of own) for (let value = 1; value <= 13; value++) expect(cards.filter((c) => c.house === house && c.value === value)).toHaveLength(8 / houses)
    }
  })
  it('gives all four houses their turn, and always one red and one black when two play', () => {
    expect(new Set([0, 1, 2, 3].map((d) => housesOf(d, { houses: 1 })[0])).size).toBe(4)
    const red = (house: string) => house === 'sun' || house === 'comet'
    for (let d = 0; d < 4; d++) expect(housesOf(d, { houses: 2 }).filter(red)).toHaveLength(1)
  })
  it('is the same for the same number, for ever', () => {
    expect(s.deal(1, { houses: 2 }).column1!.map((c) => `${c.house} ${c.value}`)).toMatchInlineSnapshot(`
      [
        "comet 3",
        "comet 6",
        "star 2",
        "comet 6",
        "comet 1",
        "star 3",
      ]
    `)
  })
})

describe('moves', () => {
  it('a card goes on any card that is one higher, whatever its house, and on an empty column', () => {
    const t = tableOf(['sun 5', 'star 6', 'sun 6', 'sun 7', ''])
    expect([2, 3, 4, 5].map((to) => can(t, 1, to))).toEqual([true, true, false, true])
  })
  it('only a run of one house moves together', () => {
    const t = tableOf(['star 9, star 8, sun 7, sun 6', 'moon 8', 'moon 10', ''])
    expect(can(t, 1, 2, 2)).toBe(true)
    expect(can(t, 1, 3, 4)).toBe(false)
    expect(can(t, 1, 4, 3)).toBe(false)
    expect(runOf(tableOf(['-star 9, star 8']).column1!)).toBe(1)
  })
  it('turns over the card that was covered', () => {
    const t = play(tableOf(['-star 9, sun 5', 'star 6']), { from: 'column1', to: 'column2', count: 1 })
    expect(t.column1!.map((c) => c.faceUp)).toEqual([true])
  })
  it('a full run leaves for the next free place, with the Architect on top, and uncovers what lay below', () => {
    const t = play(tableOf([`-sun 4, ${run(13, 2)}`, 'star 1'], { tower1: run(13, 1, 'sun') }), { from: 'column2', to: 'column1', count: 1 })
    expect(t.column1!.map((c) => [c.value, c.faceUp])).toEqual([[4, true]])
    expect(t.tower2!.map((c) => c.value)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
  })
  it('thirteen cards of two houses stay', () => {
    const t = play(tableOf([`${run(13, 8)}, ${run(7, 2, 'sun')}`, 'sun 1']), { from: 'column2', to: 'column1', count: 1 })
    expect(t.column1).toHaveLength(13)
  })
  const stock = Array.from({ length: 20 }, () => '-star 1').join(', ')
  it('the stock deals one card face up on every column, but not while one is empty', () => {
    const t = tableOf([], { stock })
    const move = s.stockMove(t)!
    const after = play(t, move)
    expect(after.stock).toHaveLength(10)
    expect(COLUMNS.every((c) => after[c]!.length === 3 && after[c]!.at(-1)!.faceUp)).toBe(true)
    expect(s.stockMove(tableOf([''], { stock }))).toBeNull()
    expect(s.steps(tableOf([''], { stock }), move)).toBeNull()
  })
  it('with fewer than ten cards on the table, empty columns don’t stop the stock', () => {
    expect(s.stockMove(tableOf(['star 4', ...Array.from({ length: 9 }, () => '')], { stock }))).not.toBeNull()
  })
  it('a dealt card can finish towers', () => {
    const t = tableOf([run(13, 2), run(13, 2)], { stock: Array.from({ length: 10 }, () => '-star 1').join(', ') })
    const after = play(t, s.stockMove(t)!)
    expect(TOWERS.filter((tower) => after[tower]!.length)).toHaveLength(2)
    expect(after.column1).toHaveLength(0)
  })
  it('legal moves are exactly those that the rules accept', () => {
    const pick = dice(5)
    for (let deal = 1; deal <= 6; deal++) {
      let t: Table = s.deal(deal, { houses: deal % 2 ? 1 : 2 })
      for (let i = 0; i < 40; i++) {
        const legal = s.legalMoves(t)
        const names = new Set(legal.map((m) => JSON.stringify(m)))
        for (const from of s.piles) for (const to of s.piles) for (const count of [1, 2, 3, 10])
          expect(s.steps(t, { from, to, count }) !== null).toBe(names.has(JSON.stringify({ from, to, count })))
        if (!legal.length) break
        t = play(t, legal[pick(legal.length)]!)
      }
    }
  })
})

describe('finishing', () => {
  const towers = Object.fromEntries(TOWERS.slice(0, 7).map((tower) => [tower, run(13, 1)]))
  it('is offered when only joining is left, and wins', () => {
    const t = tableOf([run(13, 9), run(8, 5), run(4, 1), ...Array.from({ length: 7 }, () => '')], towers)
    const rest = s.resolve(t)!
    expect(s.isWon(rest.reduce(play, t))).toBe(true)
  })
  it('is not offered with a hidden card or a stock', () => {
    const empty = Array.from({ length: 8 }, () => '')
    expect(s.resolve(tableOf([`-star 13, ${run(12, 5)}`, run(4, 1), ...empty], towers))).toBeNull()
    expect(s.resolve(tableOf([run(13, 5), run(4, 1), ...empty], { ...towers, stock: '-star 1' }))).toBeNull()
  })
})

/** The second opinion: every move that the rules allow, from every position. */
function plainly(start: Table, limit: number): 'yes' | 'no' | 'unknown' {
  const key = (t: Table) => COLUMNS.map((c) => t[c]!.map((x) => `${x.faceUp ? '' : '-'}${x.house}${x.value}`).join()).sort().join('|')
  const hidden = (t: Table) => COLUMNS.reduce((n, c) => n + t[c]!.filter((x) => !x.faceUp).length, 0)
  const before = hidden(start)
  const seen = new Set([key(start)])
  const queue = [start]
  for (let at = queue.pop(); at; at = queue.pop())
    for (const move of s.legalMoves(at)) {
      const next = play(at, move)
      if (before ? hidden(next) < before : s.isWon(next)) return 'yes'
      const name = key(next)
      if (seen.has(name)) continue
      if (seen.size >= limit) return 'unknown'
      seen.add(name)
      queue.push(next)
    }
  return 'no'
}

describe('the solver', () => {
  it.each(BOTH)('with %i: wins by moves that the rules accept', (houses) => {
    for (let deal = 1; deal <= 8; deal++) {
      const t = s.deal(deal, { houses })
      const solution = solve(t, 1_000_000)
      if (solution.answer === 'yes') expect(s.isWon(solution.moves.reduce(play, t))).toBe(true)
    }
  })
  /** The end of a game as it might be: the stock is used up and most towers stand. */
  function smallTable(pick: (n: number) => number): Table {
    const houses = pick(2) ? ['star'] : ['star', 'sun']
    const open = 1 + pick(2)
    const deck = Array.from({ length: open }, (_, i) => run(13, 1, houses[i % houses.length]).split(', ')).flat()
    for (let i = deck.length - 1; i > 0; i--) {
      const j = pick(i + 1)
      ;[deck[i], deck[j]] = [deck[j]!, deck[i]!]
    }
    const columns: string[][] = Array.from({ length: 10 }, () => [])
    const used = open === 1 ? 2 + pick(3) : 5 + pick(6)
    deck.forEach((card, i) => columns[i < used ? i : pick(used)]!.push(card))
    const covered = pick(3) ? 1 + pick(3) : 0
    // No empty columns for most of them, or nearly everything could be won.
    const block = pick(4) ? 'star 13' : ''
    return lesson(s.piles, columns.map((cards) => cards.map((card, i) => (i < Math.min(covered, cards.length - 1) ? `-${card}` : card)).join(', ') || block),
      Object.fromEntries(TOWERS.slice(0, 8 - open).map((tower) => [tower, run(13, 1)]))).table
  }
  it('on "lost" never disagrees with a plain search that uses only the rules', { timeout: 60_000 }, () => {
    const pick = dice(7)
    const count = { yes: 0, no: 0, unknown: 0 }
    let known = 0
    for (let i = 0; i < 400; i++) {
      const t = smallTable(pick)
      const plain = plainly(t, 4000)
      count[plain]++
      if (plain === 'unknown') continue
      for (const shortest of [false, true]) {
        const found = all(searchWayOn(t, 50_000, shortest))
        // Going wide may take too long. Then it says so.
        if (found.answer === 'unknown') continue
        expect(found.answer, `table ${i}`).toBe(plain)
        known++
        if (found.answer === 'yes') found.moves.reduce(play, t)
      }
    }
    expect(known).toBeGreaterThan(400)
    expect(count.yes, JSON.stringify(count)).toBeGreaterThan(50)
    expect(count.no, JSON.stringify(count)).toBeGreaterThan(50)
  })
})

describe('the list of deals', () => {
  const numbers = (gaps: number[]) => gaps.map((_, i) => gaps.slice(0, i + 1).reduce((a, b) => a + b, 0))
  it('holds 1,000 for each level and number of houses, no number twice, and every one can be won', () => {
    const deals = BOTH.flatMap((houses) => LEVELS.flatMap((level) => {
      expect(spiderDeals.oddsOf(houses, level)).toBeNull()
      return numbers(list[houses].levels[level].winnable)
    }))
    expect(new Set(deals).size).toBe(6000)
  })
  it('tells the truth: samples solved and measured again', { timeout: 60_000 }, () => {
    const pick = dice(4)
    for (const houses of BOTH)
      for (const level of LEVELS) {
        const deals = numbers(list[houses].levels[level].winnable)
        for (let i = 0; i < 3; i++) {
          const deal = deals[pick(deals.length)]!
          expect(solve(s.deal(deal, { houses }), 1_000_000).answer).toBe('yes')
          expect(rate(deal, houses), `deal ${deal}`).toBe(level)
        }
      }
  })
})
