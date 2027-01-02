import { describe, expect, it } from 'vitest'
import { randomSource } from '../src/engine/random'
import { applySteps, invertSteps, type Card, type House, type Move, type Table } from '../src/engine/table'
import { pyramid as p, PYRAMID, turnsLeft } from '../src/rules/pyramid/rules'
import { PEAKS, tripeaks as t } from '../src/rules/tripeaks/rules'
import * as pyramidPlayer from '../src/solver/pyramid/player'
import * as pyramidSolver from '../src/solver/pyramid/solve'
import * as peaksPlayer from '../src/solver/tripeaks/player'
import * as peaksSolver from '../src/solver/tripeaks/solve'

type Rules = { steps: (table: Table, move: Move) => ReturnType<typeof p.steps>; legalMoves: (table: Table) => Move[]; isWon: (table: Table) => boolean }
const play = (rules: Rules, table: Table, moves: readonly Move[]) =>
  moves.reduce((at, move) => {
    const steps = rules.steps(at, move)
    if (!steps) throw new Error(`Illegal: ${move.from} ${move.to}`)
    return applySteps(at, steps)
  }, table)
const all = <T, R>(search: Generator<T, R>): R => { for (;;) { const s = search.next(); if (s.done) return s.value } }

/** The second opinion: nothing but the rules, every move from every position. */
function plainly(rules: Rules, table: Table, limit: number, isGoal = rules.isWon): 'yes' | 'no' | 'unknown' {
  const key = (x: Table) => Object.values(x).map((cards) => cards.map((c) => c.id).join()).join('|')
  const seen = new Set([key(table)])
  const queue = [table]
  for (let at = queue.pop(); at; at = queue.pop()) {
    if (isGoal(at)) return 'yes'
    for (const move of rules.legalMoves(at)) {
      const next = applySteps(at, rules.steps(at, move)!)
      const name = key(next)
      if (seen.has(name)) continue
      if (seen.size >= limit) return 'unknown'
      seen.add(name)
      queue.push(next)
    }
  }
  return 'no'
}
/** A table as it may come up after random play, with fewer cards in the stock so that the plain search gets to its end. */
function middle(rules: Rules, start: Table, seed: number, moves: number, stock: number): Table {
  const random = randomSource(seed)
  let table: Table = { ...start, stock: start.stock!.slice(-stock) }
  for (let i = 0; i < moves; i++) {
    const legal = rules.legalMoves(table)
    const takes = legal.filter((m) => m.from !== 'stock' && m.to !== 'stock')
    const from = takes.length ? takes : legal
    if (!from.length || rules.isWon(table)) break
    const move = from[random() % from.length]!
    table = applySteps(table, rules.steps(table, move)!)
  }
  return table
}
const card = (value: number, id = 0, house: House = 'sun', faceUp = true): Card => ({ id, house, value, faceUp })
const only = (piles: readonly string[], some: Record<string, Card[]>): Table => ({ ...Object.fromEntries(piles.map((pile) => [pile, []])), ...some })
const go = (from: string, to: string, count = 1): Move => ({ from, to, count })

describe('Pyramid: the rules', () => {
  const deal = p.deal(1)
  it('deals 28 cards face up and 24 to the stock, always the same for the same number', () => {
    expect(PYRAMID.every((pile) => deal[pile]!.length === 1 && deal[pile]![0]!.faceUp)).toBe(true)
    expect(deal.stock).toHaveLength(24)
    const cards = [...PYRAMID.flatMap((pile) => deal[pile]!), ...deal.stock!]
    expect(new Set(cards.map((c) => `${c.house} ${c.value}`)).size).toBe(52)
    expect(deal.pyramid1![0]!.id).toBe(0)
    expect(PYRAMID.slice(0, 6).map((pile) => `${deal[pile]![0]!.house} ${deal[pile]![0]!.value}`)).toMatchInlineSnapshot(`
      [
        "sun 9",
        "sun 1",
        "sun 10",
        "sun 4",
        "moon 8",
        "comet 10",
      ]
    `)
  })
  it('two free cards go if they make 13, an Architect goes alone', () => {
    const some = only(p.piles, { pyramid22: [card(6)], pyramid23: [card(7, 1)], pyramid24: [card(13, 2)], pyramid25: [card(6, 3)] })
    expect(play(p, some, [go('pyramid22', 'pyramid23')]).gone).toHaveLength(2)
    expect(play(p, some, [go('pyramid24', 'gone')]).gone).toHaveLength(1)
    expect(p.steps(some, go('pyramid22', 'pyramid25'))).toBeNull()
    expect(p.steps(some, go('pyramid22', 'gone'))).toBeNull()
  })
  it('an Architect alone on the waste pairs with nothing', () => {
    const some = only(p.piles, { pyramid1: [card(1)], waste: [card(13, 1)] })
    expect(p.legalMoves(some)).toEqual([go('waste', 'gone')])
  })
  it('a card under another one is not free, not even for that one', () => {
    const some = only(p.piles, { pyramid16: [card(6)], pyramid22: [card(7, 1)], waste: [card(7, 2)] })
    expect(p.steps(some, go('pyramid16', 'pyramid22'))).toBeNull()
    expect(p.steps(some, go('waste', 'pyramid16'))).toBeNull()
  })
  it('the top of the waste pairs with the pyramid and with the card beneath it', () => {
    const some = only(p.piles, { pyramid22: [card(4)], waste: [card(1, 1), card(4, 2), card(9, 3)] })
    expect(play(p, some, [go('waste', 'pyramid22')]).waste).toHaveLength(2)
    expect(play(p, some, [go('waste', 'waste')]).waste!.map((c) => c.value)).toEqual([1])
  })
  it('the stock can be turned over twice, and undo brings that back', () => {
    const table = only(p.piles, { pyramid1: [card(1)], stock: [card(5, 1, 'sun', false), card(6, 2, 'sun', false)], passes: deal.passes! as Card[] })
    const through = play(p, table, [go('stock', 'waste'), go('stock', 'waste')])
    expect(through.waste!.map((c) => c.value)).toEqual([6, 5])
    const steps = p.steps(through, p.stockMove(through)!)!
    const again = applySteps(through, steps)
    expect(again.stock).toEqual(table.stock)
    expect(turnsLeft(again)).toBe(1)
    expect(applySteps(again, invertSteps(steps))).toEqual(through)
    const third = play(p, again, [go('stock', 'waste'), go('stock', 'waste'), go('waste', 'stock', 2), go('stock', 'waste'), go('stock', 'waste')])
    expect(p.stockMove(third)).toBeNull()
    expect(p.steps(third, go('waste', 'stock', 2))).toBeNull()
  })
  it('finishes by itself only where there is never a choice', () => {
    expect(p.resolve(only(p.piles, { pyramid1: [card(3)], stock: [card(10, 1, 'sun', false), card(8, 2, 'sun', false)] }))).toHaveLength(3)
    expect(p.resolve(only(p.piles, { pyramid22: [card(3)], pyramid23: [card(3, 1)], waste: [card(10, 2)], stock: [card(10, 3, 'sun', false)] }))).toBeNull()
    expect(p.resolve(only(p.piles, { pyramid1: [card(3)] }))).toBeNull()
  })
})

describe('TriPeaks: the rules', () => {
  it('deals three peaks with ten open cards, one card to the waste and 23 to the stock', () => {
    const deal = t.deal(1)
    expect(PEAKS.filter((pile) => deal[pile]![0]!.faceUp)).toEqual(PEAKS.slice(18))
    expect([deal.waste!.length, deal.stock!.length]).toEqual([1, 23])
    expect(new Set(Object.values(deal).flat().map((c) => `${c.house} ${c.value}`)).size).toBe(52)
    expect(deal.stock!.map((c) => c.value).slice(-5)).toMatchInlineSnapshot(`
      [
        8,
        10,
        12,
        8,
        5,
      ]
    `)
  })
  it.each([[7, 8, true], [9, 8, true], [13, 1, true], [1, 13, true], [12, 1, false], [8, 8, false]])('%i on %i: %s', (value, top, fits) => {
    expect(!!t.steps(only(t.piles, { peak19: [card(value)], waste: [card(top, 1)] }), go('peak19', 'waste'))).toBe(fits)
  })
  it('turns over what becomes free, and only that', () => {
    const some = only(t.piles, {
      peak10: [card(2, 9, 'sun', false)], peak11: [card(2, 10, 'sun', false)],
      peak19: [card(5)], peak20: [card(6, 1)], peak21: [card(7, 2)], waste: [card(4, 3)],
    })
    const one = play(t, some, [go('peak19', 'waste')])
    expect(one.peak10![0]!.faceUp).toBe(false)
    const two = play(t, one, [go('peak20', 'waste')])
    expect([two.peak10![0]!.faceUp, two.peak11![0]!.faceUp]).toEqual([true, false])
    expect(t.steps(one, go('peak10', 'waste'))).toBeNull()
  })
  it('has no second pass', () => {
    expect(t.stockMove(only(t.piles, { waste: [card(1)] }))).toBeNull()
  })
})

describe('the solvers say the same as a plain search', () => {
  it('Pyramid', { timeout: 60_000 }, () => {
    const answers = { yes: 0, no: 0, unknown: 0 }
    for (let seed = 1; seed <= 240; seed++) {
      const start = p.deal(seed)
      const win = pyramidSolver.solve(start, 30_000)
      if (win.answer !== 'yes') continue
      // Near the end of a win, and then a few moves that may spoil it.
      const before = play(p, start, win.moves.slice(0, Math.max(0, win.moves.length - 4 - (seed % 20))))
      const near = seed % 3 ? { ...before, passes: [] } : before
      const table = middle(p, near, seed, seed % 9, 24)
      const plain = plainly(p, table, 20_000)
      const solution = pyramidSolver.solve(table, 1_000_000)
      answers[plain]++
      if (plain !== 'unknown') expect(solution.answer, `seed ${seed}`).toBe(plain)
      if (solution.answer === 'yes') expect(p.isWon(play(p, table, solution.moves))).toBe(true)
      // "Lost" may be silent, but never wrong.
      if (all(pyramidSolver.searchWayOn(table, 1_000_000)).answer === 'no' && plain !== 'unknown') expect(plain).toBe('no')
    }
    expect(Math.min(answers.yes, answers.no)).toBeGreaterThan(20)
  })
  it('TriPeaks', { timeout: 60_000 }, () => {
    const answers = { yes: 0, no: 0, unknown: 0 }
    const lost = { yes: 0, no: 0, unknown: 0 }
    for (let seed = 1; seed <= 400; seed++) {
      const table = middle(t, t.deal(seed), seed, seed % 40, 4 + (seed % 12))
      const plain = plainly(t, table, 4000)
      const solution = peaksSolver.solve(table, 1_000_000)
      answers[plain]++
      if (plain !== 'unknown') expect(solution.answer, `seed ${seed}`).toBe(plain)
      if (solution.answer === 'yes') expect(t.isWon(play(t, table, solution.moves))).toBe(true)
      const bare = { ...table, stock: [] }
      const hidden = (x: Table) => PEAKS.filter((pile) => x[pile]![0]?.faceUp === false).length
      const on = plainly(t, bare, 4000, hidden(bare) ? (x) => hidden(x) < hidden(bare) : t.isWon)
      lost[on]++
      expect(all(peaksSolver.searchWayOn(bare, 1_000_000)).answer).toBe(on)
      if (table.stock!.length) expect(all(peaksSolver.searchWayOn(table, 10)).answer).toBe('unknown')
    }
    expect(Math.min(answers.yes, answers.no, lost.yes, lost.no)).toBeGreaterThan(10)
  })
  it('on the first pass, Pyramid is lost only where that can be seen', () => {
    // The 6 lies under the only 7s that are left.
    const some = { ...only(p.piles, { pyramid16: [card(6)], pyramid22: [card(7, 1)], stock: [card(2, 2, 'sun', false)] }), passes: p.deal(1).passes! }
    expect(all(pyramidSolver.searchWayOn(some, 1000)).answer).toBe('no')
    expect(all(pyramidSolver.searchWayOn({ ...some, stock: [card(7, 2, 'sun', false), card(6, 3, 'sun', false)] }, 1000)).answer).toBe('unknown')
  })
})

describe.each([['Pyramid', p, pyramidPlayer], ['TriPeaks', t, peaksPlayer]] as const)('the simulated player of %s', (_, rules, player) => {
  it('is always the same, and its won games are real', () => {
    for (let deal = 1; deal <= 20; deal++) {
      const table = rules.deal(deal)
      const wins = player.winsOf(table, deal, 60)
      expect(wins.length / 60).toBe(player.easeOf(table, deal, 60))
      for (const moves of wins) expect(rules.isWon(play(rules, table, moves))).toBe(true)
    }
  })
  it('hints by what can be seen: another order of the stock changes nothing', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const table = middle(rules, rules.deal(seed), seed, seed % 15, 24)
      expect(player.suggest({ ...table, stock: table.stock!.toReversed() })).toEqual(player.suggest(table))
    }
  })
})
it('a hint in TriPeaks does not depend on hidden cards', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const table = middle(t, t.deal(seed), seed, seed % 15, 24)
    const other = Object.fromEntries(Object.entries(table).map(([pile, cards]) => [pile, cards.map((c) => (c.faceUp ? c : { ...c, value: 1 + ((c.value + seed) % 13) }))]))
    expect(peaksPlayer.suggest(other)).toEqual(peaksPlayer.suggest(table))
  }
})
