import { describe, expect, it } from 'vitest'
import { layOut } from '../src/app/layout'
import { artDeco } from '../src/art/art-deco/cards'
import { KINDS } from '../src/app/games'
import { viewOf } from '../src/app/view'
import { klondikeKind } from '../src/app/games/klondike'
import type { Card, Table } from '../src/engine/table'
import { klondike, COLUMNS } from '../src/rules/klondike/rules'

const windows = [[1280, 720], [1920, 1080], [1024, 768], [768, 1024], [390, 844], [844, 390]] as const
const deal = klondike.deal(1, { draw: 1 })
const all = Object.values(deal).flat()
const longest: Table = {
  ...Object.fromEntries(klondike.piles.map((p) => [p, []])),
  column7: all.slice(0, 19).map((c, i): Card => ({ ...c, faceUp: i >= 6 })),
}

describe.each(windows)('%i x %i', (width, height) => {
  it('keeps the longest column inside, with every value readable', () => {
    const l = layOut(klondikeKind.board, longest, width, height)
    const ys = longest.column7!.map((c) => l.cards.get(c.id)!.y)
    expect(ys.at(-1)! + l.cardHeight).toBeLessThanOrEqual(height)
    for (let i = 7; i < 19; i++) expect(ys[i]! - ys[i - 1]!).toBeGreaterThanOrEqual(l.cardWidth * 0.19 - 0.01)
  })
  it('keeps all piles inside and apart', () => {
    const l = layOut(klondikeKind.board, deal, width, height)
    const xs = COLUMNS.map((c) => l.piles[c]!.x)
    expect(xs[0]).toBeGreaterThanOrEqual(0)
    expect(xs[6]! + l.cardWidth).toBeLessThanOrEqual(width)
    for (let i = 1; i < 7; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(l.cardWidth)
  })
})

it('uses wide strips while there is room', () => {
  const l = layOut(klondikeKind.board, deal, 1280, 720)
  const [a, b] = deal.column2!.map((c) => l.cards.get(c.id)!.y)
  expect(b! - a!).toBeGreaterThan(l.cardWidth * 0.07)
})
it('fans the last three cards of the waste', () => {
  const waste = all.slice(0, 5).map((c) => ({ ...c, faceUp: true }))
  const l = layOut(klondikeKind.board, { ...longest, column7: [], waste }, 1280, 720)
  const xs = waste.map((c) => l.cards.get(c.id)!.x)
  expect(xs[0]).toBe(xs[2])
  expect(xs[3]).toBeGreaterThan(xs[2]!)
  expect(xs[4]).toBeGreaterThan(xs[3]!)
  expect(xs[4]! + l.cardWidth).toBeLessThan(l.piles.sun!.x)
})

// What a phone leaves for the table, once its browser and the game's own bars have taken their part.
const phones = [
  [360, 410, 'upright'], [390, 510, 'upright'], [430, 590, 'upright'], [464, 300, 'sideways'], [668, 340, 'sideways'], [754, 380, 'sideways'],
] as const
describe.each(phones)('a phone with %i x %i, %s', (width, height, view) => {
  it.each(KINDS.filter((kind) => !kind.board.seats).map((kind) => [kind.id, kind] as const))('%s: everything in reach, every value readable', (id, { board, deal }) => {
    const table: Table = { ...Object.fromEntries(Object.keys(deal(1, 1)).map((p) => [p, []])), [board.columns[0]!]: longest.column7! }
    const l = layOut(board, table, width, height, view)
    for (const { x, y } of Object.values(l.piles)) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + l.cardWidth).toBeLessThanOrEqual(width)
      expect(y + l.cardHeight).toBeLessThanOrEqual(height)
    }
    const ys = longest.column7!.map((c) => l.cards.get(c.id)!.y)
    const size = (artDeco('sun', 1, 1, l.header).text.size / 200) * l.cardWidth
    expect(size).toBeGreaterThanOrEqual(id === 'spider' ? 13 : 14)
    const header = (l.header / 200) * l.cardWidth * 0.95
    for (let i = 7; i < 19; i++) expect(ys[i]! - ys[i - 1]!).toBeGreaterThanOrEqual(header)
    expect(height - ys.at(-1)!).toBeGreaterThanOrEqual(header)
  })
})
describe.each([...phones, [1280, 600, 'table'], [1920, 940, 'table'], [768, 900, 'table']] as const)('cards at seats of their own, %i x %i, %s', (width, height, view) => {
  it.each(KINDS.filter((kind) => kind.board.seats).map((kind) => [kind.id, kind] as const))('%s: everything in reach, every value readable', (id, { board, deal }) => {
    const l = layOut(board, deal(1, 1), width, height, view)
    for (const { x, y } of Object.values(l.piles)) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x + l.cardWidth).toBeLessThanOrEqual(width)
      expect(y + l.cardHeight).toBeLessThanOrEqual(height + 0.01)
    }
    expect((artDeco('sun', 1, 1, l.header).text.size / 200) * l.cardWidth).toBeGreaterThanOrEqual(id === 'tripeaks' ? (view === 'table' ? 12.5 : 13) : 14)
    // No card covers the header of another one: not in the pyramid, and not on the waste beside it.
    const header = (l.header / 200) * l.cardWidth
    const rects = Object.values(l.piles)
    for (const a of rects) for (const b of rects) {
      if (a === b || Math.abs(a.x - b.x) >= l.cardWidth || b.y < a.y) continue
      expect(b.y - a.y).toBeGreaterThanOrEqual(header)
    }
  })
  it('the two open cards of Pyramid’s waste touch no card of the pyramid', () => {
    const { board, deal } = KINDS.find((kind) => kind.id === 'pyramid')!
    const start = deal(1, 1)
    const waste = start.stock!.slice(0, 5)
    const l = layOut(board, { ...start, waste, stock: [] }, width, height, view)
    for (const { x, y } of waste.map((card) => l.cards.get(card.id)!)) for (const pile of board.columns) {
      const other = l.piles[pile]!
      expect(Math.abs(other.x - x) >= l.cardWidth - 0.01 || Math.abs(other.y - y) >= l.cardHeight - 0.01).toBe(true)
    }
  })
})
it('knows a phone by its shorter side', () => {
  expect([[390, 664], [844, 340], [768, 1024], [500, 900], [1280, 499]].map(([w, h]) => viewOf(w!, h!))).toEqual(['upright', 'sideways', 'table', 'table', 'sideways'])
})
