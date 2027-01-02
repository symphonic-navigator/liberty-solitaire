import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { klondikeDeals } from '../src/app/deals/klondike'
import { balanceOf, cashNow, Game, gainOf, totalOf, type Storage } from '../src/app/game'
import { klondikeKind } from '../src/app/games/klondike'
import { vegasNumbers } from '../src/app/vegas'
import type { Move } from '../src/engine/table'
import { homeOf } from '../src/rules/klondike/vegas'
import { playByHints } from './support/hasty'
import won from './support/won-game.json'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
const start = (mode = 1, deals = [won.deal, won.deal, 78], storage: Storage = memory()) => {
  const game = new Game({ storage, nextDeal: ({ level }) => ({ deal: deals.shift() ?? 99, level, again: false }), now: () => 1000 })
  game.change({ vegas: true, mode })
  game.newDeal()
  return game
}
const isHome = (m: Move) => ['sun', 'comet', 'moon', 'star'].includes(m.to)
/** Plays by the game's own hints until there is none. */
const byHints = (game: Game, most = 1000) => {
  for (let i = 0; i < most && game.state.phase === 'playing'; i++) {
    game.hint()
    vi.advanceTimersByTime(5000)
    const { hint } = game.state
    if (!hint || hint === 'none') return
    expect(game.move(hint), 'a hint is always a move that can be made').toBe(true)
  }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('a game of Vegas', () => {
  it('is for the next deal: the one on the table stays as it was', () => {
    const game = new Game({ storage: memory(), nextDeal: ({ level }) => ({ deal: 77, level, again: false }), now: () => 1000 })
    game.change({ vegas: true })
    expect(game.state.vegas).toBe(false)
    game.newDeal()
    expect(game.state.vegas).toBe(true)
  })
  it('can be switched off again, which a reload remembers', () => {
    const storage = memory()
    const game = start(1, [5, 5], storage)
    const reload = () => new Game({ storage, nextDeal: () => { throw new Error('there is a game') }, now: () => 1000 }).state.settings.vegas
    expect(reload()).toBe(true)
    game.change({ vegas: false })
    expect(reload()).toBe(false)
  })
  it('costs 52 with the first move, and not before', () => {
    const game = start()
    expect(cashNow(game.state)).toBe(0)
    game.draw()
    expect(cashNow(game.state)).toBe(-52)
  })
  it('pays 5 for each card, and Undo takes them back, but not what the game costs', () => {
    const game = start(1, [5, 5])
    byHints(game, 60)
    const home = homeOf(game.state.session.table)
    expect(home).toBeGreaterThan(0)
    expect(cashNow(game.state)).toBe(home * 5 - 52)
    while (game.state.session.at) game.undo()
    expect(cashNow(game.state)).toBe(-52)
  })
  it('goes through the stock once with draw 1, and three times with draw 3', () => {
    for (const [mode, passes] of [[1, 1], [3, 3]] as const) {
      const game = start(mode, [12, 12])
      let drawn = 0
      while (game.draw()) drawn++
      expect(drawn).toBe(passes * (24 / mode) + passes - 1)
      expect(game.legalMoves().some((m) => m.to === 'stock')).toBe(false)
      // Undo gives the pass back.
      if (mode === 3) {
        for (let i = 0; i < 9; i++) game.undo()
        expect(game.draw()).toBe(true)
        expect(game.state.session.table.waste).toHaveLength(0)
      }
    }
  })
  it('is the same after a reload in the middle, passes and money included', () => {
    const storage = memory()
    const game = start(3, [12, 12], storage)
    for (let i = 0; i < 20; i++) game.draw()
    byHints(game, 5)
    const again = new Game({ storage, nextDeal: () => { throw new Error('there is a game') }, now: () => 1000 })
    expect(again.state.vegas).toBe(true)
    expect(cashNow(again.state)).toBe(cashNow(game.state))
    expect(again.legalMoves()).toEqual(game.legalMoves())
  })
  it('brings no points, and changes nothing about the score', () => {
    const game = start()
    expect(gainOf(game.state)).toBe(0)
    byHints(game)
    expect(totalOf(game.state)).toBe(0)
    expect(game.state.record).toMatchObject({ played: 0, won: 0, wins: [], seen: [] })
  })
  it('brings no money when the same deal is played again', () => {
    const game = start()
    game.draw()
    game.giveUp()
    game.tryAgain()
    game.draw()
    expect(game.state.vegas).toBe(true)
    expect(cashNow(game.state)).toBe(0)
  })
  it('says when there is nothing more to earn, and only then', () => {
    let ends = 0
    for (let deal = 1; deal <= 25; deal++) {
      for (const mode of [1, 3]) {
        const game = start(mode, [1, deal])
        byHints(game)
        vi.advanceTimersByTime(20_000)
        if (game.state.phase !== 'playing' || game.state.offer) continue
        ends++
        expect(game.state.lost, `deal ${deal}, draw ${mode}`).toBe(true)
        expect(game.legalMoves().some(isHome)).toBe(false)
      }
    }
    expect(ends).toBeGreaterThan(20)
  })
})

describe('the balance', () => {
  const draw = (game: Game, times: number) => { for (let i = 0; i < times; i++) game.draw() }
  it('has the running game in it, and each ended game once', () => {
    const storage = memory()
    const game = start(1, [5, 5, 6, 7], storage)
    expect(balanceOf(game.state)).toBe(0)
    byHints(game, 60)
    const first = cashNow(game.state)
    expect(first).not.toBe(-52)
    expect(balanceOf(game.state)).toBe(first)
    game.giveUp()
    expect(balanceOf(game.state)).toBe(first)
    expect(cashNow(game.state)).toBe(first)
    game.newDeal()
    expect(balanceOf(game.state)).toBe(first)
    draw(game, 2)
    expect(balanceOf(game.state)).toBe(first - 52)
    // After a reload too.
    const again = new Game({ storage, nextDeal: () => { throw new Error('there is a game') }, now: () => 1000 })
    expect(balanceOf(again.state)).toBe(first - 52)
  })
  it('does not lose a game that is replaced without giving up', () => {
    const game = start(1, [5, 5, 6])
    draw(game, 1)
    game.newDeal()
    expect(balanceOf(game.state)).toBe(-52)
  })
  it('a deal looked at without a move costs nothing, and neither does one played again', () => {
    const game = start(1, [5, 5, 6])
    game.newDeal()
    expect(balanceOf(game.state)).toBe(0)
    draw(game, 1)
    game.giveUp()
    game.tryAgain()
    draw(game, 3)
    game.giveUp()
    expect(balanceOf(game.state)).toBe(-52)
  })
  it('gets 208 dollars for all 52 cards, once', () => {
    // This player wins some deals within the passes.
    for (let deal = 1; deal < 200; deal++) {
      const game = start(3, [1, deal])
      byHints(game)
      game.finish()
      game.finish()
      if (game.state.phase !== 'won') continue
      expect(cashNow(game.state)).toBe(208)
      expect(balanceOf(game.state)).toBe(208)
      game.newDeal()
      expect(balanceOf(game.state)).toBe(208)
      return
    }
    throw new Error('no win')
  })
  it('stays while another game is on the table, and the points beside it stay as well', () => {
    const game = start()
    draw(game, 1)
    game.switchTo('freecell')
    expect(game.state.vegas).toBe(false)
    expect(game.state.settings.vegas).toBe(false)
    game.switchTo('klondike')
    expect(game.state.vegas).toBe(true)
    expect(balanceOf(game.state)).toBe(-52)
  })
  it('goes back to zero on demand', () => {
    const game = start(1, [5, 5, 6])
    draw(game, 1)
    game.giveUp()
    game.resetVegas()
    expect(balanceOf(game.state)).toBe(0)
  })
  it('the numbers fit sums counted by hand', () => {
    const games = [14, 0, 52, 10].map((home, at) => ({ deal: at, mode: 1, home, at }))
    expect(vegasNumbers([])).toBeNull()
    // 18 - 52 + 208 - 2
    expect(vegasNumbers(games)).toEqual({ played: 4, balance: 172, best: 208, average: 19, allHome: 1 })
  })
  it('leaves out what is damaged', () => {
    const storage = memory({ 'liberty-solitaire/vegas': JSON.stringify([{ deal: 1, draw: 1, home: 14, at: 1 }, { deal: 1, draw: 2, home: 14, at: 1 }, { deal: 2, draw: 1, home: 53, at: 1 }, null]) })
    expect(balanceOf(start(1, [5, 5], storage).state)).toBe(18)
  })
})

describe('the deals of Vegas', () => {
  it('come from all numbers there are, but never from those that bring points', () => {
    const listed = [1, 2, 3].map((n) => klondikeDeals.pick({ mode: 1, level: 'easy', solvable: false }, new Set(), () => n / 10).deal)
    const chances = [...listed.map((deal) => (deal - 0.5) / (2 ** 32 - 1)), 0.5]
    const choice = { mode: 3, level: 'easy', solvable: false, vegas: true } as const
    expect(klondikeKind.pick(choice, new Set(), () => chances.shift()!)).toEqual({ deal: 2 ** 31, level: 'easy', again: false })
    expect(chances).toEqual([])
    expect(klondikeKind.pick(choice, new Set(), () => 1 - 2 ** -32).deal).toBe(2 ** 32 - 1)
  })
  it('the hints of the points game would need more passes', () => {
    // So that the tests above mean something: without the limit, the same deals go on.
    const turnovers = [1, 2, 3, 4, 5].map((deal) => playByHints(deal, 1).moves.filter((m) => m.to === 'stock').length)
    expect(Math.max(...turnovers)).toBeGreaterThan(0)
  })
})
