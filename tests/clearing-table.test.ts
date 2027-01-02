// Pyramid and TriPeaks as the player meets them: deals, points, sounds, cursor.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cursor } from '../src/app/cursor'
import { LEVELS } from '../src/app/deals/list'
import { pyramidDeals } from '../src/app/deals/pyramid'
import pyramidList from '../src/app/deals/pyramid.json'
import { tripeaksDeals } from '../src/app/deals/tripeaks'
import tripeaksList from '../src/app/deals/tripeaks.json'
import { Game, gainOf } from '../src/app/game'
import { kindOf } from '../src/app/games'
import { texts } from '../src/app/languages'
import { readTable, tellOf } from '../src/app/tell'
import type { GameId } from '../src/app/games/kind'
import { cuesOf } from '../src/app/sound/cues'
import type { Move } from '../src/engine/table'
import { pyramid } from '../src/rules/pyramid/rules'
import { tripeaks } from '../src/rules/tripeaks/rules'
import { solve as solvePyramid } from '../src/solver/pyramid/solve'
import { solve as solveTriPeaks } from '../src/solver/tripeaks/solve'
import { dice } from './support/plain-search'

const numbers = (gaps: readonly number[]) => { let at = 0; return gaps.map((gap) => (at += gap)) }
const pick = dice(11)
const ODDS = { easy: 20, medium: 10, hard: 5 }

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function start(id: GameId, deal: number) {
  const game = new Game({ storage: { get: () => null, set: () => {} }, nextDeal: ({ level }) => ({ deal, level, again: false }), now: () => 0 })
  game.switchTo(id)
  return game
}

describe('the lists of deals', () => {
  it('hold 3,000 for each level, no number twice, with exactly the odds that are shown', () => {
    const all = { pyramid: [] as number[], tripeaks: [] as number[] }
    for (const level of LEVELS) {
      const { winnable, unwinnable } = pyramidList[1].levels[level]
      expect(winnable.length + unwinnable.length).toBe(3000)
      expect(pyramidDeals.oddsOf(1, level)).toBe(ODDS[level])
      all.pyramid.push(...numbers(winnable), ...numbers(unwinnable))
      expect(tripeaksList[1].levels[level].winnable).toHaveLength(3000)
      expect(tripeaksDeals.oddsOf(1, level)).toBeNull()
      all.tripeaks.push(...numbers(tripeaksList[1].levels[level].winnable))
    }
    for (const deals of Object.values(all)) {
      expect(new Set(deals).size).toBe(9000)
      // Deal numbers of the day start at ten million.
      expect(Math.max(...deals)).toBeLessThan(10_000_000)
      expect(Math.min(...deals)).toBeGreaterThan(0)
    }
  })
  it('tell the truth: samples solved again', { timeout: 60_000 }, () => {
    for (const level of LEVELS) {
      const { winnable, unwinnable } = pyramidList[1].levels[level]
      for (const [truth, list] of [['yes', numbers(winnable)], ['no', numbers(unwinnable)]] as const)
        for (let i = 0; i < 4; i++) {
          const deal = list[pick(list.length)]!
          expect(pyramidDeals.verdictOf(deal, 1)).toBe(truth)
          expect(solvePyramid(pyramid.deal(deal), 1_000_000).answer, `Pyramid ${deal}`).toBe(truth)
        }
      const peaks = numbers(tripeaksList[1].levels[level].winnable)
      for (let i = 0; i < 4; i++) {
        const deal = peaks[pick(peaks.length)]!
        expect(solveTriPeaks(tripeaks.deal(deal), 2_000_000).answer, `TriPeaks ${deal}`).toBe('yes')
      }
    }
  })
  it('a deal is measured in the game just as it was measured for the list', { timeout: 60_000 }, () => {
    for (const level of LEVELS)
      for (const [id, list] of [['pyramid', pyramidList], ['tripeaks', tripeaksList]] as const)
        for (const deal of numbers(list[1].levels[level].winnable).slice(0, 3)) expect(kindOf(id).levelOf(deal, 1), `${id} ${deal}`).toBe(level)
  })
})

describe('points', () => {
  it('Pyramid brings them only with the risk of a deal without a win, TriPeaks always', () => {
    const game = start('pyramid', 2)
    expect([gainOf(game.state), game.state.solvable]).toEqual([1000, false])
    game.change({ solvable: true })
    game.newDeal()
    expect([gainOf(game.state), game.state.solvable]).toEqual([0, true])
    game.switchTo('tripeaks')
    expect(gainOf(game.state)).toBe(1000)
  })
})

describe('sounds', () => {
  const notes = (game: Game, act: () => void) => {
    const before = game.state
    act()
    return cuesOf(before, game.state).map((cue) => cue.sound).filter((sound) => sound.startsWith('tower'))
  }
  it('climb with a run in TriPeaks, and a card from the stock starts again', () => {
    const game = start('tripeaks', 1)
    const win = solveTriPeaks(tripeaks.deal(1), 2_000_000)
    if (win.answer !== 'yes') throw new Error('no win')
    let run = 0
    let longest = 0
    for (const move of win.moves.slice(0, -1)) {
      const heard = notes(game, () => game.move(move))
      run = move.from === 'stock' ? 0 : run + 1
      longest = Math.max(longest, run)
      if (run) expect(heard.map((sound) => sound.split('-').at(-1))).toEqual([String(Math.min(run, 13))])
    }
    expect(longest).toBeGreaterThan(3)
  })
  it('finish a whole tower with every pair in Pyramid', () => {
    const game = start('pyramid', 2)
    const pair = () => game.legalMoves().find((m) => m.from.startsWith('pyramid') && m.to.startsWith('pyramid'))
    while (!pair()) game.draw()
    const heard = notes(game, () => game.move(pair()!))
    expect(heard).toHaveLength(2)
    expect(heard[1]).toMatch(/-13$/)
  })
})

describe('the cursor', () => {
  it('sends a TriPeaks card and a lone Architect with one press, and offers each partner in Pyramid', () => {
    for (const id of ['pyramid', 'tripeaks'] as const)
      for (let deal = 1; deal <= 20; deal++) {
        const game = start(id, deal)
        const cursor = new Cursor(game)
        cursor.press()
        const place = cursor.state.at!
        const targets = new Set(game.legalMoves().filter((m: Move) => m.from === place.pile && m.count === place.count).map((m) => m.to))
        const { at } = game.state.session
        cursor.press()
        const isSent = game.state.session.at > at
        expect(isSent, `${id} ${deal}`).toBe(place.pile === 'stock' || targets.has('waste') || targets.has('gone'))
        if (!isSent) expect(targets).toContain(cursor.state.held!.to)
      }
  })
})

describe('words for a screen reader', () => {
  const t = texts.en
  it('name both cards of a pair, and say nothing of finished towers', () => {
    const game = start('pyramid', 2)
    const win = solvePyramid(pyramid.deal(2), 1_000_000)
    if (win.answer !== 'yes') throw new Error('no win')
    for (const move of win.moves.slice(0, -1)) {
      const before = game.state
      game.move(move)
      const told = tellOf(t, game.board, before, game.state)
      if (before.session.table.gone!.length === game.state.session.table.gone!.length) expect(told).toMatch(/^(Drawn: |The waste is the stock again)/)
      else expect(told).toMatch(/^[^,]+(, [^,]+)? to Cleared cards\.$/)
    }
  })
  it('read stock and waste of TriPeaks, and how many cards are hidden, but not where', () => {
    const game = start('tripeaks', 1)
    const all = readTable(t, game.board, game.state.session.table)
    expect(all).toContain('Waste: ')
    expect(all).toMatch(/18 face down\.$/)
    expect(all).not.toContain('Row 1')
  })
})
