import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type Storage } from '../src/app/game'
import { pointsFor, scoreOf } from '../src/app/record'
import type { Move } from '../src/engine/table'
import { klondike } from '../src/rules/klondike/rules'
import { LOST_DEAL, playHastily } from './support/hasty'
import won from './support/won-game.json'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
const start = (storage: Storage = memory(), deals = [won.deal, 77, 78]) =>
  new Game({ storage, nextDeal: () => deals.shift() ?? 99, now: () => 1000 })
const playAll = (game: Game) => (won.moves as Move[]).forEach((m) => expect(game.move(m)).toBe(true))
const win = (game: Game) => { playAll(game); game.finish(); game.finish() }

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('score', () => {
  it('pays 1,000 for draw 1 and 2,000 for draw 3', () => {
    expect([pointsFor(1), pointsFor(3)]).toEqual([1000, 2000])
  })
  it('counts the same deal with the same draw mode once', () => {
    const at = 0
    expect(scoreOf([{ deal: 1, draw: 1, at }, { deal: 1, draw: 1, at }, { deal: 1, draw: 3, at }, { deal: 2, draw: 1, at }])).toBe(4000)
  })
})

describe('a game', () => {
  it('opens on a new draw 1 deal', () => {
    const { deal, draw, phase } = start().state
    expect({ deal, draw, phase }).toEqual({ deal: won.deal, draw: 1, phase: 'playing' })
  })
  it('refuses an illegal move and changes nothing', () => {
    const game = start()
    const before = game.state
    expect(game.move({ from: 'column1', to: 'column1', count: 1 })).toBe(false)
    expect(game.state).toBe(before)
  })
  it('offers to finish only when that wins', () => {
    const game = start()
    expect(game.state.offer).toBeNull()
    game.finish()
    expect(game.state.phase).toBe('playing')
    playAll(game)
    expect(game.state.offer).not.toBeNull()
  })
  it('finishes by itself, and the score goes up', () => {
    const game = start()
    playAll(game)
    game.finish()
    expect(game.state.phase).toBe('resolving')
    vi.runAllTimers()
    expect(game.state.phase).toBe('won')
    expect(scoreOf(game.state.record.wins)).toBe(1000)
    expect(game.state.record).toMatchObject({ played: 1, won: 1 })
  })
  it('a second press skips to the win', () => {
    const game = start()
    win(game)
    expect(game.state.phase).toBe('won')
  })
  it('undo stops the finishing and steps back card by card', () => {
    const game = start()
    playAll(game)
    game.finish()
    vi.advanceTimersByTime(1000)
    const { at } = game.state.session
    expect(at).toBeGreaterThan(won.moves.length)
    game.undo()
    expect(game.state.phase).toBe('playing')
    expect(game.state.session.at).toBe(at - 1)
    vi.runAllTimers()
    expect(game.state.session.at).toBe(at - 1)
  })
  it('lets nothing interfere while it finishes', () => {
    const game = start()
    playAll(game)
    game.finish()
    const { session } = game.state
    expect(klondike.legalMoves(session.table, { draw: 1 }).some((m) => game.move(m))).toBe(false)
    expect(game.state.session).toBe(session)
  })
  it('a won game stands', () => {
    const game = start()
    win(game)
    const { at } = game.state.session
    game.undo()
    expect(game.state.session.at).toBe(at)
  })
  it('counts a deal as played with its first move, once', () => {
    const game = start()
    expect(game.state.record.played).toBe(0)
    game.draw(); game.undo(); game.draw()
    expect(game.state.record.played).toBe(1)
    game.newDeal()
    expect(game.state.record.played).toBe(1)
  })
  it('takes a new draw mode for the next deal only', () => {
    const game = start()
    game.change({ draw: 3 })
    expect(game.state.draw).toBe(1)
    game.newDeal()
    expect(game.state.draw).toBe(3)
  })
})

describe('saving', () => {
  it('comes back where it was, redo included', () => {
    const storage = memory()
    const game = start(storage)
    playAll(game)
    game.undo()
    const again = start(storage)
    expect(again.state.deal).toBe(won.deal)
    expect(again.state.session).toEqual(game.state.session)
    again.draw()
    expect(again.state.record.played).toBe(1)
  })
  it('keeps score, statistics and settings', () => {
    const storage = memory()
    const game = start(storage)
    game.change({ draw: 3, language: 'it' })
    win(game)
    const again = start(storage)
    expect(again.state.record).toEqual(game.state.record)
    expect(again.state.settings).toEqual({ draw: 3, language: 'it', music: true, volume: 0.6 })
  })
  it('deals anew after a won game, without paying twice', () => {
    const storage = memory()
    win(start(storage))
    const again = start(storage, [5])
    expect([again.state.deal, again.state.phase]).toEqual([5, 'playing'])
    expect(scoreOf(again.state.record.wins)).toBe(1000)
  })
  it.each([
    ['no JSON', '{{{'],
    ['another shape', '{"a":1}'],
    ['null', 'null'],
    ['an illegal move', JSON.stringify({ rules: 'klondike', version: 1, deal: 1, draw: 1, counted: true, at: 1, moves: [{ from: 'column1', to: 'column1', count: 1 }] })],
    ['other rules', JSON.stringify({ rules: 'klondike', version: 999, deal: 1, draw: 1, counted: true, at: 0, moves: [] })],
  ])('sets a broken save aside: %s', (_, text) => {
    const storage = memory({ 'liberty-solitaire/game': text })
    const game = start(storage, [42])
    expect(game.state.deal).toBe(42)
    expect(storage.data['liberty-solitaire/game-broken']).toBe(text)
  })
  it('runs without storage and says so', () => {
    const refuse = () => { throw new Error('denied') }
    const game = start({ get: refuse, set: refuse })
    win(game)
    expect(game.state.phase).toBe('won')
    expect(game.state.cannotSave).toBe(true)
  })
  it('keeps a win that another window added', () => {
    const storage = memory()
    const one = start(storage)
    const two = start(storage, [won.deal])
    win(one)
    two.newDeal()
    two.draw()
    expect(scoreOf(two.state.record.wins)).toBe(1000)
  })
})

describe('lost games', () => {
  const lostGame = () => {
    const game = start(memory(), [LOST_DEAL, 99])
    for (const move of playHastily(LOST_DEAL)) game.move(move)
    vi.runAllTimers()
    return game
  }
  it('are recognised a moment after the move', () => {
    const game = start()
    expect(game.state.lost).toBe(false)
    expect(lostGame().state.lost).toBe(true)
  })
  it('stay open: play on, undo, or begin anew', () => {
    const game = lostGame()
    expect(game.state.phase).toBe('playing')
    expect(game.draw()).toBe(true)
    expect(game.state.lost).toBe(true)
    while (game.state.session.at > 0) game.undo()
    vi.runAllTimers()
    expect(game.state.lost).toBe(false)
    game.newDeal()
    expect(game.state.lost).toBe(false)
  })
  it('a winnable game is never called lost on its way', () => {
    const game = start()
    for (const move of won.moves as Move[]) {
      game.move(move)
      vi.runAllTimers()
      expect(game.state.lost).toBe(false)
    }
  })
})
