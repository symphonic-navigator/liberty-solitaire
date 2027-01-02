import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { klondikeDeals } from '../src/app/deals/klondike'
import { balanceOf, cashNow, Game, gainOf, totalOf, type Storage } from '../src/app/game'
import { readCode } from '../src/app/codes'
import { texts } from '../src/app/languages'
import { shareText } from '../src/app/names'
import { readProgress, summaryOf, writeProgress, type Progress } from '../src/app/progress'
import { klondikeKind } from '../src/app/games/klondike'
import { mergeVegas, NO_VEGAS, vegasNumbers } from '../src/app/vegas'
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
    const storage = memory({ 'liberty-solitaire/vegas': JSON.stringify({ since: 0, games: [{ deal: 1, draw: 1, home: 14, at: 1 }, { deal: 1, draw: 2, home: 14, at: 1 }, { deal: 2, draw: 1, home: 53, at: 1 }, null] }) })
    expect(balanceOf(start(1, [5, 5], storage).state)).toBe(18)
  })
})

describe('a deal of Vegas chosen by its code', () => {
  it('keeps to the passes, but brings no money, played again neither', () => {
    const game = new Game({ storage: memory(), nextDeal: ({ level }) => ({ deal: 77, level, again: false }), now: () => 1000 })
    game.playDeal(readCode('V1-12')!)
    expect(game.state).toMatchObject({ deal: 12, mode: 1, vegas: true, chosen: true })
    let drawn = 0
    while (game.draw()) drawn++
    expect(drawn).toBe(24)
    expect(cashNow(game.state)).toBe(0)
    game.giveUp()
    game.tryAgain()
    expect(game.state).toMatchObject({ vegas: true, chosen: true })
    game.draw()
    game.newDeal()
    expect(balanceOf(game.state)).toBe(0)
    expect(game.state.vegas).toBe(false)
  })
  it('doesn’t come with points later', () => {
    const game = start()
    game.playDeal(readCode(`V1-${won.deal}`)!)
    game.draw()
    expect(game.state.record.seen).toContain(won.deal)
  })
  it('ends the game on the table, which is paid out', () => {
    const game = start(1, [5, 5])
    game.draw()
    game.playDeal(readCode('K3-9')!)
    expect(game.state.vegas).toBe(false)
    expect(balanceOf(game.state)).toBe(-52)
  })
  it('is shared as Vegas', () => {
    expect(shareText(texts.en, start(3, [5, 5]).state)).toBe('Liberty Solitaire, Klondike, Vegas, Draw 3, deal V3-5.\nhttps://symphonic-navigator.github.io/liberty-solitaire/#V3-5')
  })
})

describe('Vegas in the saved progress', () => {
  let now = 1000
  const at = (deals: number[], storage = memory()) =>
    new Game({ storage, nextDeal: ({ level }) => ({ deal: deals.shift() ?? 99, level, again: false }), now: () => (now += 1000) })
  const copy = (game: Game) => readProgress(writeProgress(game.progress())) as Progress
  /** One game paid out, one that is running. */
  const player = (storage = memory()) => {
    const game = at([5, 6, 7], storage)
    game.change({ vegas: true })
    game.newDeal()
    game.draw()
    game.newDeal()
    game.draw()
    return game
  }
  it('comes along with the running game, and twice is the same as once', () => {
    const mine = player()
    const saved = copy(mine)
    expect(summaryOf(saved)).toEqual({ games: 1, score: 0 })
    const other = at([42])
    other.addProgress(saved)
    other.addProgress(saved)
    expect(other.state).toMatchObject({ deal: 7, vegas: true })
    expect(balanceOf(other.state)).toBe(-104)
    mine.addProgress(saved)
    expect(balanceOf(mine.state)).toBe(-104)
  })
  it('doesn’t bring back a game that was paid out here', () => {
    const mine = player()
    const saved = copy(mine)
    mine.newDeal()
    mine.addProgress(saved)
    expect(mine.state.deal).toBe(99)
    expect(balanceOf(mine.state)).toBe(-104)
  })
  it('doesn’t undo "back to zero"', () => {
    const mine = player()
    mine.newDeal()
    const saved = copy(mine)
    mine.resetVegas()
    mine.addProgress(saved)
    expect(balanceOf(mine.state)).toBe(0)
    const other = at([42])
    other.addProgress(saved)
    other.addProgress(copy(mine))
    expect(balanceOf(other.state)).toBe(0)
  })
  it('counts a deal once that was ended on two devices: as it ended first', () => {
    const one = { since: 0, games: [{ deal: 5, mode: 1, home: 10, at: 20 }] }
    const two = { since: 0, games: [{ deal: 5, mode: 1, home: 30, at: 30 }, { deal: 5, mode: 3, home: 1, at: 10 }] }
    const both = { since: 0, games: [two.games[1], one.games[0]] }
    expect(mergeVegas(one, two)).toEqual(both)
    expect(mergeVegas(two, one)).toEqual(both)
  })
  it('may be missing in an older file, but not be damaged', () => {
    const data = JSON.parse(writeProgress(player().progress()))
    data.vegas.games[0].home = 53
    expect(readProgress(JSON.stringify(data))).toBe('bad')
    data.vegas = 7
    expect(readProgress(JSON.stringify(data))).toBe('bad')
    delete data.vegas
    expect(readProgress(JSON.stringify(data))).toMatchObject({ vegas: NO_VEGAS })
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
