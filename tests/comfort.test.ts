import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cursor, placesOf, step } from '../src/app/cursor'
import { Game, type Storage } from '../src/app/game'
import { KINDS } from '../src/app/games'
import { handed } from '../src/app/games/kind'
import { texts } from '../src/app/languages'
import { timeText } from '../src/app/names'
import { pileName, readTable, tellOf } from '../src/app/tell'
import { randomSource } from '../src/engine/random'
import { applySteps, type Move } from '../src/engine/table'
import { firstWinByClicks } from './support/clicks'
import { route } from './support/route'
import won from './support/won-game.json'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
let now = 0
const start = (storage: Storage = memory()) =>
  new Game({ storage, nextDeal: ({ level }) => ({ deal: won.deal, level, again: false }), now: () => now })
const moves = won.moves as Move[]
const t = texts.en

beforeEach(() => { vi.useFakeTimers(); now = 1_000_000 })
afterEach(() => void vi.useRealTimers())

describe('comfort settings', () => {
  const chosen = { oneClick: false, speed: 'fast', leftHanded: true, highContrast: true, counters: true } as const
  it('are the same in every game, and come back', () => {
    const storage = memory()
    const game = start(storage)
    game.change(chosen)
    for (const { id } of KINDS) {
      game.switchTo(id)
      expect(game.state.settings).toMatchObject(chosen)
      expect(start(storage).state.settings).toMatchObject(chosen)
    }
  })
  it('know whether a way to move was ever chosen', () => {
    const storage = memory()
    expect(start(storage).state.settings.oneClick).toBeNull()
    start(storage).change({ oneClick: false })
    expect(start(storage).state.settings.oneClick).toBe(false)
  })
})

describe.each(KINDS)('the left-handed table of $name', (kind) => {
  const { board } = kind
  const left = handed(board, true)
  it('has the same piles in the same number of places', () => {
    expect(Object.keys(left.upper).toSorted()).toEqual(Object.keys(board.upper).toSorted())
    expect(new Set(Object.values(left.upper)).size).toBe(Object.values(left.upper).length)
    expect(left.columns).toEqual(board.columns)
  })
  it('lets the cursor reach every place from every other', () => {
    for (let deal = 1; deal <= 12; deal++) {
      const random = randomSource(deal)
      let table = kind.deal(deal, kind.modes[0]!)
      for (let i = 0; i < 40; i++) {
        const legal = kind.legalMoves(table, kind.modes[0]!)
        const places = placesOf(legal)
        for (const start of places) {
          const queue = [start]
          for (const at of queue)
            for (const way of ['up', 'down', 'left', 'right'] as const) {
              const next = step(left, table, places, at, way)
              if (!queue.some((p) => p.pile === next.pile && p.count === next.count)) queue.push(next)
            }
          expect(queue).toHaveLength(places.length)
        }
        const move = legal[random() % legal.length]
        if (!move) break
        table = applySteps(table, kind.steps(table, move, kind.modes[0]!)!)
      }
    }
  })
})

describe.each(KINDS)('whole games of $name', (kind) => {
  it.each([false, true])('can be won with nothing but clicks, and with arrows and Enter (left-handed: %s)', (leftHanded) => {
    const { deal, clicks } = firstWinByClicks(kind, leftHanded)
    const game = new Game({ storage: memory(), nextDeal: ({ level }) => ({ deal, level, again: false }), now: () => now })
    game.switchTo(kind.id)
    game.newDeal()
    game.change({ leftHanded })
    const cursor = new Cursor(game)
    cursor.press()
    // Each move is made by pressing keys, as they would be pressed on this table.
    for (const { move, after } of clicks) {
      route(game, cursor, move)
      expect(game.state.session.table).toEqual(after)
    }
    game.finish()
    game.finish()
    expect(game.state.phase).toBe('won')
  })
})

describe('the clock', () => {
  const wait = (game: Game, seconds: number) => {
    for (let i = 0; i < seconds; i++) { now += 1000; game.tick() }
  }
  it('starts with the first move, and sleeps with the computer', () => {
    const game = start()
    game.wakeClock()
    wait(game, 20)
    expect(game.time).toBe(0)
    game.move(moves[0]!)
    wait(game, 65)
    expect(timeText(game.time!)).toBe('1:05')
    now += 3_600_000
    game.tick()
    expect(timeText(game.time!)).toBe('1:05')
  })
  it('goes on after a reload, and begins anew with each deal', () => {
    const storage = memory()
    const game = start(storage)
    game.wakeClock()
    game.move(moves[0]!)
    wait(game, 10)
    game.rest()
    const again = start(storage)
    expect(again.time).toBe(10_000)
    again.newDeal()
    expect(again.time).toBe(0)
  })
  it('says nothing about a game that began before there was a clock', () => {
    const storage = memory()
    start(storage).move(moves[0]!)
    const key = 'liberty-solitaire/game'
    const { time: _, ...old } = JSON.parse(storage.data[key]!)
    storage.data[key] = JSON.stringify(old)
    const game = start(storage)
    expect(game.state.session.at).toBe(1)
    wait(game, 3)
    expect(game.time).toBeNull()
  })
  it('is written as on a clock', () => {
    expect([0, 59_999, 252_000, 3_852_000].map(timeText)).toEqual(['0:00', '0:59', '4:12', '1:04:12'])
  })
})

it('starts a deal over, as the same game, and everything can be done again', () => {
  const game = start()
  for (const move of moves.slice(0, 12)) game.move(move)
  const { dealt, record, session } = game.state
  game.startOver()
  expect(game.state.session.at).toBe(0)
  expect([game.state.dealt, game.state.record]).toEqual([dealt, record])
  for (let i = 0; i < 12; i++) game.redo()
  expect(game.state.session).toEqual(session)
})

describe('words for a screen reader', () => {
  it('tell every move of a whole game, and what was taken back', () => {
    const game = start()
    for (const move of moves) {
      const before = game.state
      game.move(move)
      const told = tellOf(t, game.board, before, game.state)
      expect(told).toMatch(/\.$/)
      expect(told).not.toMatch(/undefined|[{}]/)
      if (move.from === 'stock') expect(told).toMatch(/^Drawn: /)
    }
    const before = game.state
    game.undo()
    expect(tellOf(t, game.board, before, game.state)).toBe(t.undone)
  })
  it.each(KINDS)('read the table of $name from any pile on', ({ id }) => {
    const game = start()
    game.switchTo(id)
    const all = readTable(t, game.board, game.state.session.table)
    expect(all).not.toMatch(/undefined|[{}]/)
    const open = game.board.columns.filter((pile) => game.state.session.table[pile]!.at(-1)?.faceUp)
    expect(all.startsWith(`${pileName(t, game.board, open[0]!)}: `)).toBe(true)
    expect(readTable(t, game.board, game.state.session.table, open[2]).startsWith(`${pileName(t, game.board, open[2]!)}: `)).toBe(true)
  })
  it('never give away a hidden card', () => {
    const game = start()
    const table = game.state.session.table
    expect(readTable(t, game.board, table)).toContain('Column 7: ')
    expect(readTable(t, game.board, table)).toContain('6 face down')
  })
})
