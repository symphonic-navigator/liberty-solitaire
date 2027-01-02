import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cursor, placesOf, step, targetsOf, type Direction } from '../src/app/cursor'
import { Game, gainOf, totalOf, type Storage } from '../src/app/game'
import { KINDS, kindOf } from '../src/app/games'
import type { GameId, Kind } from '../src/app/games/kind'
import { layOut } from '../src/app/layout'
import { LANGUAGES, texts } from '../src/app/languages'
import { cuesOf } from '../src/app/sound/cues'
import { randomSource } from '../src/engine/random'
import { applySteps, invertSteps, type Move, type Table } from '../src/engine/table'
import won from './support/won-game.json'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
const numbers: Record<GameId, number> = { klondike: won.deal, freecell: 1, spider: 1, pyramid: 2, tripeaks: 1 }
const start = (storage: Storage = memory()) =>
  new Game({ storage, nextDeal: ({ game, level }) => ({ deal: numbers[game], level, again: false }), now: () => 1000 })
const NEW = KINDS.filter((kind) => kind.id !== 'klondike')
const all = <T, R>(search: Generator<T, R>): R => { for (;;) { const s = search.next(); if (s.done) return s.value } }

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

/** Moves that win the deal that `start` deals. */
function winning(kind: Kind, mode: number): readonly Move[] {
  const win = all(kind.searchWin(kind.deal(numbers[kind.id], mode), mode, 1_000_000))
  if (win.answer !== 'yes') throw new Error('The solver found no win')
  return win.moves
}

describe('several games', () => {
  it.each(NEW)('$name waits while Klondike is played, and the other way round', ({ id }) => {
    const storage = memory()
    const game = start(storage)
    game.draw()
    const klondike = game.state.session
    game.switchTo(id)
    expect(game.state).toMatchObject({ game: id, deal: numbers[id], level: 'easy' })
    game.move(game.legalMoves()[0]!)
    const other = game.state.session
    game.switchTo('klondike')
    expect(game.state.session).toEqual(klondike)
    expect(game.state.dealt).toBe(0)
    game.switchTo(id)
    expect(game.state.session).toEqual(other)
    const again = start(storage)
    expect(again.state.game).toBe(id)
    expect(again.state.session).toEqual(other)
  })
  it('wait even where the browser keeps nothing', () => {
    const refuse = () => { throw new Error('denied') }
    const game = start({ get: refuse, set: refuse })
    game.draw()
    game.change({ volume: 0.2 })
    game.switchTo('freecell')
    expect(game.state.settings.volume).toBe(0.2)
    game.switchTo('klondike')
    expect(game.state.session.at).toBe(1)
    expect(game.state.cannotSave).toBe(true)
  })
  it('have settings and statistics of their own, and share language and volume', () => {
    const storage = memory({ 'liberty-solitaire/settings': '{"draw":3,"level":"hard","solvable":true,"language":"it","volume":0.3}' })
    const game = start(storage)
    game.switchTo('freecell')
    expect(game.state.settings).toMatchObject({ mode: 1, level: 'easy', solvable: false, language: 'it', volume: 0.3 })
    game.change({ level: 'medium', language: 'fr' })
    game.move(game.legalMoves()[0]!)
    game.switchTo('klondike')
    expect(game.state.settings).toMatchObject({ mode: 3, level: 'hard', solvable: true, language: 'fr' })
    expect(game.state.record.seen).toEqual([])
    expect(start(storage).state.settings).toEqual(game.state.settings)
  })
  it('a save and a score from before there were several belong to Klondike', () => {
    const game = start(memory({
      'liberty-solitaire/game': JSON.stringify({ rules: 'klondike', version: 1, deal: won.deal, draw: 1, level: 'hard', counted: true, at: 2, moves: won.moves.slice(0, 3) }),
      'liberty-solitaire/record': JSON.stringify({ played: 3, won: 1, wins: [{ deal: 5, draw: 3, at: 0, level: 'medium' }], seen: [5] }),
    }))
    expect(game.state).toMatchObject({ game: 'klondike', level: 'hard', session: { at: 2 } })
    expect(totalOf(game.state)).toBe(3000)
    game.switchTo('freecell')
    expect(totalOf(game.state)).toBe(3000)
  })
  it('what Klondike saves can still be read by the version before', () => {
    const storage = memory()
    const game = start(storage)
    for (const move of won.moves as Move[]) game.move(move)
    expect(JSON.parse(storage.data['liberty-solitaire/game']!)).toMatchObject({ rules: 'klondike', draw: 1 })
    game.finish(); game.finish()
    expect(JSON.parse(storage.data['liberty-solitaire/record']!).wins[0]).toMatchObject({ deal: won.deal, draw: 1 })
  })
  it.each(NEW.flatMap((kind) => kind.modes.map((mode) => ({ name: kind.name, kind, mode }))))('$name, mode $mode: a win adds to the one score', ({ kind, mode }) => {
    const game = start(memory({ 'liberty-solitaire/record': JSON.stringify({ played: 1, won: 1, wins: [{ deal: 5, draw: 1, at: 0, level: 'easy' }] }) }))
    game.switchTo(kind.id)
    game.change({ mode })
    game.newDeal()
    for (const move of winning(kind, mode)) {
      if (game.state.offer) break
      expect(game.state.lost).toBe(false)
      expect(game.move(move)).toBe(true)
    }
    if (game.state.phase !== 'won') { game.finish(); game.finish() }
    expect(game.state.phase).toBe('won')
    expect(gainOf(game.state)).toBe(1000 * mode)
    expect(totalOf(game.state)).toBe(1000 + 1000 * mode)
    expect(kind.towers(game.state.session.table)).toHaveLength((kind.board.pads ?? kind.board.homes).length)
    game.switchTo('klondike')
    expect(totalOf(game.state)).toBe(1000 + 1000 * mode)
  })
  it('Spider says why it deals no row on an empty column, until the next move', () => {
    const game = start()
    game.switchTo('spider')
    const isBlocked = () => {
      const { table } = game.state.session
      return table.stock!.length > 0 && kindOf('spider').stockMove(table, 1) === null
    }
    for (const move of winning(kindOf('spider'), 1)) {
      if (isBlocked()) break
      game.move(move)
    }
    expect(isBlocked()).toBe(true)
    const { session } = game.state
    game.draw()
    expect(game.state).toMatchObject({ blocked: true, session })
    game.move(game.legalMoves()[0]!)
    expect(game.state.blocked).toBe(false)
  })
  it.each(NEW)('$name: hints never lead in circles, and every one can be followed', { timeout: 60_000 }, (kind) => {
    const { id } = kind
    const game = start()
    game.switchTo(id)
    let moves = 0
    for (; game.state.phase === 'playing' && !game.state.offer; moves++) {
      expect(moves).toBeLessThan(600)
      game.hint()
      vi.runAllTimers()
      if (game.state.hint === 'none') break
      expect(game.move(game.state.hint as Move)).toBe(true)
    }
    expect(moves).toBeGreaterThan(kind.clears ? 20 : 50)
    // With every card open from the start, the hints also lead to the win.
    if (id === 'freecell') expect(game.state.offer).not.toBeNull()
  })
})

describe.each(KINDS.filter((kind) => kind.lessons.length))('the tutorial of $name', ({ id, lessons, steps }) => {
  it('can be played to its end, one move at a time, and leaves the game alone', () => {
    const storage = memory()
    const game = start(storage)
    game.switchTo(id)
    game.change({})
    game.move(game.legalMoves()[0]!)
    const { session, record } = game.state
    const saved = { ...storage.data }
    game.teach()
    lessons.forEach(({ moves }, at) => {
      expect(game.state.lesson).toEqual({ at, done: false })
      for (const move of moves) {
        expect(game.legalMoves()[0]).toEqual(move)
        const other = kindOf(id).legalMoves(game.state.session.table, 1).find((m) => m.from !== move.from && m.from !== move.to)
        if (other) expect(game.move(other)).toBe(false)
        game.hint()
        expect(game.state.hint).toEqual(move)
        expect(game.move(move)).toBe(true)
      }
      vi.runAllTimers()
      expect(game.state.lesson).toEqual({ at, done: true })
      expect(game.legalMoves()).toEqual([])
      game.teach(at + 1)
    })
    expect(game.state.lesson).toBeNull()
    expect(game.state.session).toEqual(session)
    expect(game.state.record).toEqual(record)
    expect(storage.data).toEqual(saved)
  })
  it('works with two presses for each card, and the cursor never gets lost', () => {
    const game = start()
    game.switchTo(id)
    const cursor = new Cursor(game)
    lessons.forEach(({ moves }, at) => {
      game.teach(at)
      for (const _ of moves) {
        if (!cursor.state.visible) cursor.press()
        cursor.press()
        if (cursor.state.held) cursor.press()
      }
      expect(game.state.lesson).toEqual({ at, done: true })
      cursor.move('left')
      cursor.move('up')
    })
  })
  it('has a text for each table, in every language', () => {
    for (const language of LANGUAGES) expect(texts[language].lessons[id]).toHaveLength(lessons.length)
    for (const { table, moves } of lessons) for (const mode of kindOf(id).modes) expect(steps(table, moves[0]!, mode)).not.toBeNull()
  })
})

/** Tables from random play. */
function* positions(kind: Kind, deals: number, moves: number): Generator<{ table: Table; legal: Move[]; mode: number }> {
  for (let deal = 1; deal <= deals; deal++) {
    const mode = kind.modes[deal % kind.modes.length]!
    const random = randomSource(deal)
    let table = kind.deal(deal, mode)
    for (let i = 0; i < moves; i++) {
      const legal = kind.legalMoves(table, mode)
      if (!legal.length) break
      yield { table, legal, mode }
      table = applySteps(table, kind.steps(table, legal[random() % legal.length]!, mode)!)
    }
  }
}
const name = (p: { pile: string; count: number }) => `${p.pile} ${p.count}`

describe.each(NEW)('$name on the table', (kind) => {
  it('every place can be reached from every other, and offers what the rules allow', () => {
    for (const { table, legal, mode } of positions(kind, 12, 40)) {
      const places = placesOf(legal)
      const first = places[0]!
      for (const from of [first, places.at(-1)!]) {
        const seen = new Set([name(from)])
        const queue = [from]
        for (const at of queue)
          for (const direction of ['up', 'down', 'left', 'right'] as Direction[]) {
            const next = step(kind.board, table, places, at, direction)
            if (!seen.has(name(next))) { seen.add(name(next)); queue.push(next) }
          }
        expect(seen.size).toBe(places.length)
      }
      for (const place of places.filter((p) => p.count)) {
        expect(kind.canTake(table, place.pile, place.count)).toBe(true)
        const targets = targetsOf(kind, kind.board, table, legal, place)
        expect(targets.length).toBeGreaterThan(0)
        for (const to of targets) expect(kind.steps(table, { from: place.pile, to, count: place.count }, mode)).not.toBeNull()
      }
    }
  })
  it.each([[1280, 600], [1920, 940], [390, 700], [844, 260]])('everything stays inside %i x %i', (width, height) => {
    for (const { table } of positions(kind, 6, 60)) {
      const l = layOut(kind.board, table, width, height)
      for (const { x, y } of [...l.cards.values(), ...Object.values(l.piles)]) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(x + l.cardWidth).toBeLessThanOrEqual(width + 0.01)
        expect(y + l.cardHeight).toBeLessThanOrEqual(height + 0.01)
      }
    }
  })
  it('each move can be undone exactly', () => {
    for (const { table, legal, mode } of positions(kind, 10, 60))
      for (const move of legal.slice(0, 4)) {
        const steps = kind.steps(table, move, mode)!
        expect(applySteps(applySteps(table, steps), invertSteps(steps))).toEqual(table)
      }
  })
  it('has a sound for every move, and none when the game changes', () => {
    const game = start()
    let before = game.state
    game.switchTo(kind.id)
    expect(cuesOf(before, game.state)).toEqual([])
    const random = randomSource(3)
    for (let i = 0; i < 60; i++) {
      const legal = game.legalMoves()
      if (!legal.length) break
      before = game.state
      game.move(legal[random() % legal.length]!)
      expect(cuesOf(before, game.state).length).toBeGreaterThan(0)
    }
  })
})
