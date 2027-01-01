import { describe, expect, it } from 'vitest'
import { layOut } from '../src/app/layout'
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
