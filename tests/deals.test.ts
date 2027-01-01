import { describe, expect, it } from 'vitest'
import { klondikeDeals as deals, rate } from '../src/app/deals/klondike'
import { LEVELS } from '../src/app/deals/list'
import { klondikeKind } from '../src/app/games/klondike'
import list from '../src/app/deals/klondike.json'
import { klondike as k, type Draw } from '../src/rules/klondike/rules'
import { solve } from '../src/solver/solve'
import { dice } from './support/plain-search'

const DRAWS = [1, 3] as Draw[]
const ODDS = { easy: 20, medium: 10, hard: 5 }
const numbers = (gaps: number[]) => gaps.map((_, i) => gaps.slice(0, i + 1).reduce((a, b) => a + b, 0))
const pick = dice(3)
const chance = () => pick(1e6) / 1e6

describe('the list of deals', () => {
  it('holds 3,000 for each level and draw mode, no number twice', () => {
    const all = DRAWS.flatMap((draw) => LEVELS.flatMap((level) => {
      const { winnable, unwinnable } = list[draw].levels[level]
      expect(winnable.length + unwinnable.length).toBe(3000)
      return [...numbers(winnable), ...numbers(unwinnable)]
    }))
    expect(new Set(all).size).toBe(18_000)
  })
  it.each(LEVELS)('%s: has exactly the odds that are shown', (level) => {
    for (const draw of DRAWS) {
      const { unwinnable } = list[draw].levels[level]
      expect(deals.oddsOf(draw, level)).toBe(ODDS[level])
      expect(3000 / unwinnable.length).toBe(ODDS[level])
    }
  })
  it('was made by a solver whose numbers fit the published ones', () => {
    // Blake and Gent: 90.480% of all deals can be won in draw 1, 81.945% in draw 3. Ours leaves some undecided.
    for (const [draw, share] of [[1, 0.9048], [3, 0.81945]] as const) {
      const { deals, winnable, unwinnable } = list[draw].scan
      expect(winnable / deals).toBeLessThan(share)
      expect(1 - unwinnable / deals).toBeGreaterThan(share)
    }
  })
  it('tells the truth: samples solved again', { timeout: 60_000 }, () => {
    for (const draw of DRAWS)
      for (const level of LEVELS)
        for (const [kind, truth] of [['winnable', 'yes'], ['unwinnable', 'no']] as const) {
          const all = numbers(list[draw].levels[level][kind])
          for (let i = 0; i < 3; i++) {
            const deal = all[pick(all.length)]!
            expect(deals.verdictOf(deal, draw)).toBe(truth)
            expect(solve(k.deal(deal, { draw }), { draw }, 200_000).answer, `deal ${deal}, draw ${draw}`).toBe(truth)
          }
        }
  })
  it('measures a deal in the game just as it was measured for the list', () => {
    for (const draw of DRAWS)
      for (const level of LEVELS)
        for (const deal of numbers(list[draw].levels[level].winnable).slice(0, 4)) expect(rate(deal, draw), `deal ${deal}`).toBe(level)
    expect(LEVELS).toContain(klondikeKind.levelOf(4_000_000_000, 1))
  })
})

describe('the next deal', () => {
  const deal = (solvable: boolean, seen = new Set<number>()) => deals.pick({ mode: 1, level: 'hard', solvable }, seen, chance)
  it('comes with the odds that are shown', () => {
    let lost = 0
    for (let i = 0; i < 3000; i++) if (deals.verdictOf(deal(false).deal, 1) === 'no') lost++
    expect(lost / 3000).toBeCloseTo(1 / 5, 1)
  })
  it('can always be won under "solvable deals only"', () => {
    for (let i = 0; i < 500; i++) expect(deals.verdictOf(deal(true).deal, 1)).toBe('yes')
  })
  it('was not played before, and the odds hold even after many solvable games', () => {
    const winnable = numbers(list[1].levels.hard.winnable)
    const seen = new Set(winnable.slice(10))
    let lost = 0
    for (let i = 0; i < 2000; i++) {
      const next = deal(false, seen)
      expect(seen.has(next.deal)).toBe(false)
      expect(next.again).toBe(false)
      if (deals.verdictOf(next.deal, 1) === 'no') lost++
    }
    expect(lost / 2000).toBeCloseTo(1 / 5, 1)
  })
  it('gives nothing away once a kind has run out: all come again, without points', () => {
    const seen = new Set(numbers(list[1].levels.hard.unwinnable))
    const next = Array.from({ length: 200 }, () => deal(false, seen))
    expect(next.every((d) => d.again)).toBe(true)
    expect(new Set(next.map((d) => deals.verdictOf(d.deal, 1)))).toEqual(new Set(['yes', 'no']))
    expect(deal(true, seen).again).toBe(false)
  })
})
