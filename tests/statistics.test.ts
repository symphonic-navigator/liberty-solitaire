import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type Storage } from '../src/app/game'
import { scoreOf } from '../src/app/record'
import { linesOf, numbersOf, solvablePlayedOf } from '../src/app/statistics'
import { klondikeKind as kind } from '../src/app/games/klondike'
import type { Move } from '../src/engine/table'
import { MADE_UP } from './support/made-up-lines'
import won from './support/won-game.json'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
let now = 0
const start = (storage: Storage = memory(), deals: number[] = [won.deal, 77, 78]) =>
  new Game({ storage, nextDeal: ({ level }) => ({ deal: deals.shift() ?? 99, level, again: false }), now: () => now })
const play = (game: Game) => { for (const move of won.moves as Move[]) { now += 1000; game.move(move) } }
const win = (game: Game) => { game.wakeClock(); play(game); game.finish(); game.finish() }

beforeEach(() => { vi.useFakeTimers(); now = 1_000_000 })
afterEach(() => void vi.useRealTimers())

describe('the numbers', () => {
  const record = { ...start().state.record, lines: MADE_UP }
  it('of a made-up list are those counted by hand', () => {
    expect(numbersOf(linesOf(record, 1, 'easy'))).toEqual({ played: 8, won: 5, impossible: 1, rate: 5 / 7, bestTime: 192_000, fewestMoves: 98, row: 3 })
    expect(numbersOf(linesOf(record, 1, 'medium'))).toEqual({ played: 1, won: 0, impossible: 1, rate: null, bestTime: null, fewestMoves: null, row: 0 })
    expect(numbersOf(linesOf(record, 3, 'hard'))).toEqual({ played: 2, won: 1, impossible: 0, rate: 1 / 2, bestTime: 425_000, fewestMoves: 131, row: 1 })
    expect(numbersOf(linesOf(record))).toMatchObject({ played: 11, won: 6, impossible: 2, rate: 6 / 9 })
    expect(solvablePlayedOf(record)).toBe(1)
  })
  it('of nothing are nothing', () => {
    expect(numbersOf([])).toEqual({ played: 0, won: 0, impossible: 0, rate: null, bestTime: null, fewestMoves: null, row: 0 })
  })
})

describe('a line', () => {
  it('is written at a win, with time and moves, and stays after a reload', () => {
    const storage = memory()
    const game = start(storage)
    win(game)
    const { moves } = won
    expect(game.state.record.lines).toEqual([{
      deal: won.deal, mode: 1, level: 'easy', at: now, won: true, winnable: 'yes', time: (moves.length - 1) * 1000, moves: game.state.session.at,
    }])
    expect(start(storage).state.record).toEqual(game.state.record)
  })
  it('is written once, when a game is given up, with the truth about the deal', () => {
    const game = start()
    game.draw()
    game.giveUp()
    vi.runAllTimers()
    game.newDeal()
    expect(game.state.record.lines).toMatchObject([{ won: false, winnable: kind.verdictOf(won.deal, 1) ?? 'yes' }])
    expect(game.state.record.lines).toHaveLength(1)
  })
  it('learns the truth later where the list doesn’t know the deal', () => {
    const storage = memory()
    let deal = 4_000_000_000
    while (kind.verdictOf(deal, 1)) deal++
    const game = start(storage, [deal])
    game.draw()
    game.giveUp()
    expect(game.state.record.lines).toMatchObject([{ winnable: 'unknown' }])
    vi.runAllTimers()
    const { truth, record } = game.state
    expect(truth).toMatch(/yes|no/)
    expect(record.lines).toMatchObject([{ winnable: truth }])
    expect(start(storage).state.record.lines).toEqual(record.lines)
  })
  it('is not written for a deal that was not begun, or is played again', () => {
    const game = start()
    game.newDeal()
    expect(game.state.record.lines).toEqual([])
    game.draw()
    game.giveUp()
    game.tryAgain()
    game.draw()
    game.giveUp()
    expect(game.state.record.lines).toHaveLength(1)
  })
  it('that is broken is left out, and the others stay', () => {
    const lines = [MADE_UP[0], null, 7, { ...MADE_UP[1], level: 'silly' }, { ...MADE_UP[1], moves: -1 }, { ...MADE_UP[1], mode: 2 }]
    const game = start(memory({ 'liberty-solitaire/record': JSON.stringify({ played: 0, won: 0, wins: [], lines }) }))
    expect(game.state.record.lines).toEqual([MADE_UP[0]])
  })
})

describe('games from before there were lines', () => {
  const old = (more: object = {}) => memory({
    'liberty-solitaire/game': JSON.stringify({ rules: 'klondike', version: 1, deal: won.deal, draw: 1, level: 'easy', counted: true, at: 0, moves: [], ...more }),
    'liberty-solitaire/record': JSON.stringify({ played: 12, won: 7, solvablePlayed: 2, wins: [], seen: [won.deal] }),
  })
  it('keep their totals, and nothing is guessed', () => {
    expect(start(old()).state.record).toMatchObject({ played: 12, won: 7, solvablePlayed: 2, lines: [] })
  })
  it('a running one is counted as it was then', () => {
    const game = start(old())
    win(game)
    expect(game.state.record).toMatchObject({ played: 12, won: 8, lines: [] })
    expect(scoreOf(kind, game.state.record.wins)).toBe(1000)
  })
})

it('counting anew begins at zero, and keeps the score and the deals already played', () => {
  const storage = memory()
  const game = start(storage)
  win(game)
  now += 1000
  game.countAnew()
  expect(game.state.record).toMatchObject({ played: 0, won: 0, lines: [], seen: [won.deal], since: now })
  expect(scoreOf(kind, game.state.record.wins)).toBe(1000)
  expect(start(storage).state.record).toEqual(game.state.record)
  game.switchTo('spider')
  game.countAnew('klondike')
  expect(game.recordOf('klondike').since).toBe(now)
  expect(game.recordOf('spider').since).toBe(0)
})
