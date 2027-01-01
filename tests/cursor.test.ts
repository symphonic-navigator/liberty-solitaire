import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Cursor, placesOf, step, targetsOf, type Direction } from '../src/app/cursor'
import { Game } from '../src/app/game'
import { klondikeKind as kind } from '../src/app/games/klondike'
import { randomSource } from '../src/engine/random'
import { applySteps, type Card, type House, type Move, type Table } from '../src/engine/table'
import { klondike } from '../src/rules/klondike/rules'
import { route } from './support/route'
import won from './support/won-game.json'

const DIRECTIONS: Direction[] = ['up', 'down', 'left', 'right']
const key = (p: { pile: string; count: number }) => `${p.pile} ${p.count}`

/** Tables from random play, for both draw modes. */
function* positions() {
  for (let deal = 1; deal <= 60; deal++) {
    const options = { draw: deal % 2 ? 1 : 3 } as const
    const random = randomSource(deal)
    let table = klondike.deal(deal, options)
    for (let i = 0; i < 80; i++) {
      yield { table, options }
      const moves = klondike.legalMoves(table, options)
      const real = moves.filter((m) => m.from !== 'stock' && m.to !== 'stock')
      const from = real.length && (random() % 10) < 6 ? real : moves
      const move = from[(random() % from.length)]
      if (!move) break
      table = applySteps(table, klondike.steps(table, move, options)!)
    }
  }
}

describe('places', () => {
  it('are exactly where a legal move begins, and the stock', () => {
    for (const { table, options } of positions()) {
      const legal = new Set(klondike.legalMoves(table, options).map((m) => (m.from === 'stock' || m.to === 'stock' ? 'stock 0' : key({ pile: m.from, count: m.count }))))
      expect(new Set(placesOf(klondike.legalMoves(table, options)).map(key))).toEqual(legal)
    }
  })
  it('can each be reached from each other', () => {
    for (const { table, options } of positions()) {
      const places = placesOf(klondike.legalMoves(table, options))
      for (const start of places) {
        const seen = new Set([key(start)])
        const queue = [start]
        for (const at of queue)
          for (const direction of DIRECTIONS) {
            const next = step(kind.board, table, places, at, direction)
            if (!seen.has(key(next))) { seen.add(key(next)); queue.push(next) }
          }
        expect(seen.size).toBe(places.length)
      }
    }
  })
  it('offer only legal targets, the foundation first', () => {
    for (const { table, options } of positions()) {
      for (const place of placesOf(klondike.legalMoves(table, options)).filter((p) => p.pile !== 'stock')) {
        const targets = targetsOf(kind, kind.board, table, klondike.legalMoves(table, options), place)
        expect(targets.length).toBeGreaterThan(0)
        for (const to of targets) expect(klondike.steps(table, { from: place.pile, to, count: place.count }, options)).not.toBeNull()
        const home = targets.findIndex((to) => !to.startsWith('column'))
        expect(home).toBeLessThanOrEqual(0)
      }
    }
  })
})

const card = (house: House, value: number, faceUp = true): Card => ({ id: ['sun', 'comet', 'moon', 'star'].indexOf(house) * 13 + value - 1, house, value, faceUp })
const table = (piles: Record<string, Card[]>): Table => ({ ...Object.fromEntries(klondike.piles.map((p) => [p, []])), ...piles })

/** A game that stands at this table. */
function gameAt(piles: Record<string, Card[]>) {
  const game = new Game({ storage: { get: () => null, set: () => {} }, nextDeal: ({ level }) => ({ deal: 1, level, again: false }), now: () => 0 })
  game.state = { ...game.state, session: { table: table(piles), played: [], at: 0 }, offer: null }
  return { game, cursor: new Cursor(game) }
}
const at = (cursor: Cursor) => cursor.state.at && key(cursor.state.at)

describe('the cursor', () => {
  beforeEach(() => void vi.useFakeTimers())

  it('shows itself with the first press and does nothing else', () => {
    const { game, cursor } = gameAt({ column1: [card('sun', 1)] })
    expect(cursor.state.visible).toBe(false)
    cursor.press()
    expect(cursor.state).toMatchObject({ visible: true, held: null })
    expect(game.state.session.at).toBe(0)
  })
  it('sends a card home with two presses', () => {
    const { game, cursor } = gameAt({ column3: [card('sun', 1)], column1: [card('moon', 2)] })
    cursor.move('right')
    cursor.press()
    expect(cursor.state.held).toMatchObject({ to: 'sun', targets: ['sun', 'column1'] })
    cursor.press()
    expect(game.state.session.table.sun).toHaveLength(1)
    expect(cursor.state.held).toBeNull()
  })
  it('offers the nearest column where no foundation fits, and the others with left and right', () => {
    const { cursor } = gameAt({ column1: [card('moon', 5)], column4: [card('sun', 4)], column5: [card('star', 5)] })
    cursor.move('right')
    cursor.press()
    expect(cursor.state.held?.to).toBe('column5')
    cursor.move('right')
    expect(cursor.state.held?.to).toBe('column1')
    cursor.move('left')
    expect(cursor.state.held?.to).toBe('column5')
  })
  it('goes up to the foundation and down to the column while it holds a card', () => {
    const { cursor } = gameAt({ column1: [card('moon', 2)], column3: [card('sun', 1)] })
    cursor.press()
    cursor.press()
    cursor.move('down')
    expect(cursor.state.held?.to).toBe('column1')
    cursor.move('up')
    expect(cursor.state.held?.to).toBe('sun')
  })
  it('puts back, and says when there is nothing to put back', () => {
    const { game, cursor } = gameAt({ column3: [card('sun', 1)] })
    cursor.press()
    cursor.press()
    expect(cursor.back()).toBe(true)
    expect(cursor.state.held).toBeNull()
    expect(cursor.back()).toBe(false)
    expect(game.state.session.at).toBe(0)
  })
  it('stays near where the card came from after sending it home', () => {
    const { cursor } = gameAt({ column2: [card('moon', 1)], column7: [card('comet', 1, false), card('sun', 1)], column1: [card('star', 1)] })
    cursor.move('left')
    cursor.move('left')
    expect(at(cursor)).toBe('column7 1')
    cursor.press()
    cursor.press()
    expect(at(cursor)).toBe('column7 1')
  })
  it('stays on the stock while you draw there, but follows a drawn card that fits when drawing from afar', () => {
    const piles = { stock: [card('moon', 9, false), card('sun', 1, false)], column1: [card('moon', 1)] }
    const first = gameAt(piles)
    first.cursor.move('up')
    first.cursor.move('up')
    expect(at(first.cursor)).toBe('stock 0')
    first.cursor.press()
    expect(at(first.cursor)).toBe('stock 0')
    const second = gameAt(piles)
    second.cursor.move('up')
    second.cursor.draw()
    expect(at(second.cursor)).toBe('waste 1')
  })
  it('drops what it holds when the table changes', () => {
    const { game, cursor } = gameAt({ stock: [card('moon', 9, false)], column3: [card('sun', 1)] })
    cursor.press()
    cursor.press()
    game.draw()
    expect(cursor.state.held).toBeNull()
  })
  it('is never lost, whatever is pressed', () => {
    const random = randomSource(5)
    const { game, cursor } = gameAt({})
    game.newDeal()
    cursor.press()
    const acts = [...DIRECTIONS.map((d) => () => cursor.move(d)), () => cursor.press(), () => cursor.press(), () => cursor.draw(), () => void cursor.back(), () => game.undo(), () => game.redo()]
    for (let i = 0; i < 5000 && game.state.phase === 'playing'; i++) {
      acts[(random() % acts.length)]!()
      const places = placesOf(game.legalMoves())
      if (places.length) expect(places.map(key)).toContain(at(cursor))
    }
  })
  it('wins the recorded game by stepping from place to place', () => {
    const { game, cursor } = gameAt({})
    game.newDeal()
    game.state = { ...game.state, session: { table: klondike.deal(won.deal, { draw: 1 }), played: [], at: 0 } }
    cursor.press()
    let presses = 0
    for (const move of won.moves as Move[]) {
      presses += route(game, cursor, move).length
      expect(game.state.session.played.at(-1)!.move).toEqual(move)
    }
    expect(game.state.offer).not.toBeNull()
    // Few presses for a move, or the whole thing has missed its point.
    expect(presses / won.moves.length).toBeLessThan(4.5)
  })
})
