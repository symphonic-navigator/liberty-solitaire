import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { klondikeDeals } from '../src/app/deals/klondike'
import { klondikeKind as kind } from '../src/app/games/klondike'
import { Game, gainOf, type Storage } from '../src/app/game'
import { pointsFor, scoreOf, solvableOf } from '../src/app/record'
import type { Move } from '../src/engine/table'
import { klondike } from '../src/rules/klondike/rules'
import { BLOCKED_DEAL, LOST_DEAL, playByHints, playHastily } from './support/hasty'
import won from './support/won-game.json'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
const start = (storage: Storage = memory(), deals = [won.deal, 77, 78]) =>
  new Game({ storage, nextDeal: ({ level }) => ({ deal: deals.shift() ?? 99, level, again: false }), now: () => 1000 })
const playAll = (game: Game) => (won.moves as Move[]).forEach((m) => expect(game.move(m)).toBe(true))
const win = (game: Game) => { playAll(game); game.finish(); game.finish() }

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('score', () => {
  it('pays more for harder levels, and double for draw 3', () => {
    expect((['easy', 'medium', 'hard'] as const).map((level) => [pointsFor(kind, 1, level), pointsFor(kind, 3, level)])).toEqual([[1000, 2000], [1500, 3000], [2500, 5000]])
  })
  it('never pays less than before there were levels', () => {
    expect([pointsFor(kind, 1), pointsFor(kind, 3)]).toEqual([1000, 2000])
  })
  it('pays nothing under "solvable deals only", but knows what it was worth', () => {
    const wins = [{ deal: 1, mode: 1, at: 0, level: 'hard', solvable: true }, { deal: 2, mode: 1, at: 0, level: 'easy' }] as const
    expect(scoreOf(kind, wins)).toBe(1000)
    expect(solvableOf(kind, wins)).toEqual({ won: 1, worth: 2500 })
  })
  it('counts the same deal with the same draw mode once', () => {
    const at = 0
    expect(scoreOf(kind, [{ deal: 1, mode: 1, at }, { deal: 1, mode: 1, at }, { deal: 1, mode: 3, at }, { deal: 2, mode: 1, at }])).toBe(4000)
  })
})

describe('a game', () => {
  it('opens on a new draw 1 deal', () => {
    const { deal, mode, phase } = start().state
    expect({ deal, mode, phase }).toEqual({ deal: won.deal, mode: 1, phase: 'playing' })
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
    expect(scoreOf(kind, game.state.record.wins)).toBe(1000)
    expect(game.state.record.lines).toMatchObject([{ deal: won.deal, won: true, winnable: 'yes', level: 'easy', moves: game.state.session.at }])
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
    game.newDeal()
    expect(game.state.record).toMatchObject({ seen: [], lines: [] })
    game.draw(); game.undo(); game.draw()
    expect(game.state.record).toMatchObject({ seen: [77], lines: [] })
    game.newDeal()
    expect(game.state.record).toMatchObject({ seen: [77], lines: [{ deal: 77, won: false }] })
  })
  it('takes a new draw mode for the next deal only', () => {
    const game = start()
    game.change({ mode: 3 })
    expect(game.state.mode).toBe(1)
    game.newDeal()
    expect(game.state.mode).toBe(3)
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
    expect(again.state.record.seen).toEqual([won.deal])
  })
  it('keeps score, statistics and settings', () => {
    const storage = memory()
    const game = start(storage)
    game.change({ mode: 3, language: 'it' })
    win(game)
    const again = start(storage)
    expect(again.state.record).toEqual(game.state.record)
    expect(again.state.settings).toEqual({ mode: 3, level: 'easy', solvable: false, vegas: false, taught: false, language: 'it', music: true, volume: 0.6, sounds: 0.6, oneClick: null, speed: 'normal', leftHanded: false, highContrast: false, counters: false })
  })
  it('deals anew after a won game, without paying twice', () => {
    const storage = memory()
    win(start(storage))
    const again = start(storage, [5])
    expect([again.state.deal, again.state.phase]).toEqual([5, 'playing'])
    expect(scoreOf(kind, again.state.record.wins)).toBe(1000)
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
    expect(scoreOf(kind, two.state.record.wins)).toBe(1000)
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
  it('are recognised with every card face up, when the stock is blocked in draw 3', () => {
    const storage = memory()
    start(storage).change({ mode: 3 })
    const game = start(storage, [BLOCKED_DEAL])
    game.newDeal()
    expect([game.state.deal, game.state.mode]).toEqual([BLOCKED_DEAL, 3])
    const { moves, table } = playByHints(BLOCKED_DEAL, 3)
    expect(Object.entries(table).every(([pile, cards]) => !pile.startsWith('column') || cards.every((c) => c.faceUp))).toBe(true)
    for (const move of moves) game.move(move)
    vi.runAllTimers()
    expect(game.state.offer).toBeNull()
    expect(game.state.lost).toBe(true)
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

describe('levels', () => {
  it('keeps the level of a game, whatever is set for the next one', () => {
    const storage = memory()
    const game = start(storage)
    game.change({ level: 'hard', mode: 3 })
    expect([game.state.level, gainOf(game.state)]).toEqual(['easy', 1000])
    game.newDeal()
    expect([game.state.level, gainOf(game.state)]).toEqual(['hard', 5000])
    expect(start(storage).state).toMatchObject({ level: 'hard', mode: 3 })
  })
  it('counts games under "solvable deals only" apart and without points', () => {
    const solvable = new Game({ storage: memory({ 'liberty-solitaire/settings': '{"solvable":true}' }), nextDeal: () => ({ deal: won.deal, level: 'hard', again: false }), now: () => 1 })
    win(solvable)
    expect(solvable.state.record).toMatchObject({ played: 0, won: 0, solvablePlayed: 0, lines: [{ solvable: true, won: true }] })
    expect(scoreOf(kind, solvable.state.record.wins)).toBe(0)
    expect(solvableOf(kind, solvable.state.record.wins)).toEqual({ won: 1, worth: 2500 })
  })
  it('remembers which deals were begun, not which were only dealt', () => {
    const game = start()
    game.newDeal()
    game.draw()
    expect(game.state.record.seen).toEqual([77])
  })
  it('rates wins from before there were levels, and the score never falls', () => {
    const wins = Array.from({ length: 12 }, (_, i) => ({ deal: i + 1, draw: 1, at: 0 }))
    const storage = memory({ 'liberty-solitaire/record': JSON.stringify({ played: 20, won: 12, wins }) })
    const game = start(storage)
    expect(scoreOf(kind, game.state.record.wins)).toBe(12_000)
    vi.runAllTimers()
    expect(game.state.record).toMatchObject({ played: 20, won: 12 })
    expect(game.state.record.wins.every((w) => w.level)).toBe(true)
    expect(scoreOf(kind, game.state.record.wins)).toBeGreaterThan(12_000)
    expect(start(storage).state.record).toEqual(game.state.record)
  })
  it('takes up a game from before there were levels', () => {
    const old = JSON.stringify({ rules: 'klondike', version: 1, deal: won.deal, draw: 1, counted: true, at: 1, moves: won.moves })
    const game = start(memory({ 'liberty-solitaire/game': old }))
    expect(game.state.session.at).toBe(1)
    expect(gainOf(game.state)).toBeGreaterThanOrEqual(1000)
  })
})

describe('giving up', () => {
  const truthOf = (deal: number) => {
    const game = start(memory(), [deal])
    game.draw()
    game.giveUp()
    vi.runAllTimers()
    return game.state.truth
  }
  const UNKNOWN_TO_THE_LIST = 4_000_000_000
  it('tells the truth about a deal from the list at once', () => {
    const listed = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((deal) => klondikeDeals.verdictOf(deal, 1))
    expect(listed.length).toBeGreaterThan(0)
    for (const deal of listed) expect(truthOf(deal)).toBe(klondikeDeals.verdictOf(deal, 1))
  })
  it('asks the solver about any other deal', () => {
    expect(klondikeDeals.verdictOf(UNKNOWN_TO_THE_LIST, 1)).toBeNull()
    expect(truthOf(UNKNOWN_TO_THE_LIST)).toBe('yes')
  })
  it('ends the game: no more moves, no undo, and it does not come back', () => {
    const storage = memory()
    const game = start(storage)
    game.draw()
    game.giveUp()
    expect(game.state.phase).toBe('over')
    const { session } = game.state
    game.undo()
    expect(game.draw()).toBe(false)
    expect(game.state.session).toBe(session)
    expect(start(storage, [5]).state.deal).toBe(5)
  })
  it('lets the same deal be tried again, without points and statistics', () => {
    const game = start()
    game.draw()
    game.giveUp()
    game.tryAgain()
    expect(game.state).toMatchObject({ deal: won.deal, phase: 'playing', again: true, truth: null })
    expect(gainOf(game.state)).toBe(0)
    win(game)
    expect(game.state.phase).toBe('won')
    expect(game.state.record).toMatchObject({ lines: [{ won: false }], wins: [] })
  })
  it('a retry is still a retry after a reload', () => {
    const storage = memory()
    const game = start(storage)
    game.draw()
    game.giveUp()
    game.tryAgain()
    game.draw()
    expect(start(storage).state).toMatchObject({ deal: won.deal, again: true })
  })
})

describe('hints', () => {
  it('show a move that can be made, and go away with the next move', () => {
    const game = start()
    game.hint()
    const { hint } = game.state
    expect(hint).not.toBeNull()
    expect(hint).not.toBe('none')
    expect(game.move(hint as Move)).toBe(true)
    expect(game.state.hint).toBeNull()
  })
  it('say so when everything was looked through and nothing useful is there', () => {
    const game = start(memory(), [LOST_DEAL])
    for (const move of playHastily(LOST_DEAL)) game.move(move)
    const next = () => {
      game.hint()
      vi.runAllTimers()
      return game.state.hint
    }
    let hint = next()
    for (let i = 0; i < 200 && hint !== 'none'; i++, hint = next()) expect(game.move(hint!)).toBe(true)
    expect(hint).toBe('none')
  })
  // Only Architects' columns seem to move here. A card back from its foundation is the way on, and the game can still be won.
  it.each([31, 76, 240, 1466])('lead over a card taken back from its foundation (deal %i)', (deal) => {
    const game = start(memory(), [deal])
    for (const move of playByHints(deal, 1).moves) game.move(move)
    vi.runAllTimers()
    expect(game.state.lost).toBe(false)
    const hidden = () => Object.entries(game.state.session.table).flatMap(([pile, cards]) => (pile.startsWith('column') ? cards : [])).filter((c) => !c.faceUp).length
    const before = hidden()
    const taken: string[] = []
    for (let i = 0; i < 200 && hidden() === before; i++) {
      game.hint()
      vi.runAllTimers()
      const { hint } = game.state
      expect(hint).not.toBe('none')
      taken.push((hint as Move).from)
      expect(game.move(hint as Move)).toBe(true)
    }
    expect(hidden()).toBe(before - 1)
    expect(taken.some((pile) => ['sun', 'comet', 'moon', 'star'].includes(pile))).toBe(true)
  })
  it('find the way again after a card drawn too many', () => {
    const game = start(memory(), [31])
    for (const move of playByHints(31, 1).moves) game.move(move)
    const next = () => { game.hint(); vi.runAllTimers(); return game.state.hint as Move }
    while (!['sun', 'comet', 'moon', 'star'].includes(next().from)) game.move(game.state.hint as Move)
    const back = game.state.hint as Move
    game.move(back)
    game.draw()
    expect(next()).not.toMatchObject({ from: back.to, to: back.from })
  })
})

describe('two windows', () => {
  it('the sleeping one saves nothing, and wakes up with what the other left', () => {
    const storage = memory()
    const first = start(storage)
    const second = new Game({ storage, nextDeal: ({ level }) => ({ deal: 55, level, again: false }), now: () => 1000 }, false)
    first.draw()
    first.draw()
    const saved = storage.data['liberty-solitaire/game']
    first.sleep()
    second.wake()
    expect(second.state.deal).toBe(won.deal)
    expect(second.state.session.at).toBe(2)
    second.draw()
    const later = storage.data['liberty-solitaire/game']
    expect(later).not.toBe(saved)
    first.draw()
    expect(storage.data['liberty-solitaire/game']).toBe(later)
  })
  it('opening a second window behind closed doors touches nothing', () => {
    const storage = memory()
    new Game({ storage, nextDeal: ({ level }) => ({ deal: 55, level, again: false }), now: () => 1000 }, false)
    vi.runAllTimers()
    expect(storage.data).toEqual({})
  })
  it('falling asleep stops auto-resolve, and it can be finished later', () => {
    const storage = memory()
    const game = start(storage)
    playAll(game)
    game.finish()
    vi.advanceTimersByTime(500)
    game.sleep()
    const { at } = game.state.session
    vi.runAllTimers()
    expect(game.state.session.at).toBe(at)
    game.wake()
    expect(game.state.phase).toBe('playing')
    expect(game.state.offer).not.toBeNull()
  })
})
