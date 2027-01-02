import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { codeOf, isSame, LAST_DEAL, linkOf, readCode } from '../src/app/codes'
import { Game, gainOf, type Storage } from '../src/app/game'
import type { Kind } from '../src/app/games/kind'
import { KINDS } from '../src/app/games'
import { texts } from '../src/app/languages'
import { shareText } from '../src/app/names'
import { scoreOf } from '../src/app/record'
import type { Level } from '../src/app/deals/list'
import type { Card, Move, Table } from '../src/engine/table'
import won from './support/won-game.json'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
const start = (storage: Storage = memory(), measure?: () => Promise<Level | null>) =>
  new Game({ storage, nextDeal: ({ level }) => ({ deal: 77, level, again: false }), now: () => 1000, ...(measure && { measure }) })
const CHOSEN = { game: 'klondike', mode: 1, deal: won.deal } as const
const win = (game: Game) => {
  for (const move of won.moves as Move[]) game.move(move)
  game.finish()
  game.finish()
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('codes', () => {
  it('name game, mode and deal, and can be read again', () => {
    const seen = new Set<string>()
    for (const { id, modes } of KINDS)
      for (const mode of modes)
        for (const deal of [1, 20417, LAST_DEAL]) {
          const code = { game: id, mode, deal }
          seen.add(codeOf(code))
          expect(readCode(codeOf(code))).toEqual(code)
          expect(readCode(linkOf(code))).toEqual(code)
        }
    expect(seen.size).toBe(KINDS.flatMap((kind) => kind.modes).length * 3)
    expect(codeOf({ game: 'klondike', mode: 3, deal: 20417 })).toBe('K3-20417')
    expect(linkOf({ game: 'freecell', mode: 1, deal: 7 })).toBe('https://symphonic-navigator.github.io/liberty-solitaire/#F-7')
  })
  it('are read as people write them', () => {
    const k3 = { game: 'klondike', mode: 3, deal: 20417 }
    for (const text of ['k3-20417', ' K3 - 20 417 ', 'K3–20417', '#K3-20417', 'Liberty Solitaire, deal K3-20417:\nhttps://symphonic-navigator.github.io/liberty-solitaire/#K3-20417 ']) expect(readCode(text)).toEqual(k3)
    expect(readCode('20417', { game: 'spider', mode: 2 })).toEqual({ game: 'spider', mode: 2, deal: 20417 })
  })
  it('tell Vegas from Klondike for points, with the same cards', () => {
    for (const [mode, text] of [[1, 'V1-20417'], [3, 'V3-20417']] as const) {
      const code = { game: 'klondike', mode, deal: 20417, vegas: true } as const
      expect(codeOf(code)).toBe(text)
      expect(readCode(linkOf(code))).toEqual(code)
      expect(readCode('20417', code)).toEqual(code)
      expect(isSame(code, { ...code, vegas: false })).toBe(false)
    }
    expect(readCode('V2-5')).toBeNull()
    expect(readCode('5', { game: 'klondike', mode: 1, vegas: false })).toEqual({ game: 'klondike', mode: 1, deal: 5 })
  })
  it('are refused if they mean nothing', () => {
    for (const text of ['', '#', 'hello', 'K2-5', 'K1', 'K1-', 'K1-0', '0', '-5', '1.5', 'X-5', 'K1-4294967296', '99999999999999999999', 'K1-5; drop', '1e5']) expect(readCode(text, { game: 'klondike', mode: 1 })).toBeNull()
    expect(readCode('20417')).toBeNull()
  })
})

// Codes are passed on. If one of these ever fails, links that people have kept mean other deals.
describe('a deal number means the same cards forever', () => {
  // Where cards are cleared away, an id says where a card lay at first, not which one it is.
  const nameOf = (kind: Kind, { id, house, value }: Card) => (kind.clears ? `${house} ${value}` : id)
  const FIRST = (kind: Kind, table: Table) => table[kind.board.columns[0]!]!.map((card) => nameOf(kind, card)).join(' ')
  const ALL = (kind: Kind, table: Table) => {
    let sum = 0
    for (const char of JSON.stringify(Object.keys(table).toSorted().map((pile) => [pile, table[pile]!.map((card) => nameOf(kind, card))]))) sum = (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0
    return sum
  }
  it('in every game', () => {
    const now = KINDS.flatMap((kind) => kind.modes.flatMap((mode) => [20417, LAST_DEAL].map((deal) => [codeOf({ game: kind.id, mode, deal }), FIRST(kind, kind.deal(deal, mode)), ALL(kind, kind.deal(deal, mode))])))
    expect(now).toMatchInlineSnapshot(`
      [
        [
          "K1-20417",
          "24",
          106833335,
        ],
        [
          "K1-4294967295",
          "19",
          1096886543,
        ],
        [
          "K3-20417",
          "24",
          106833335,
        ],
        [
          "K3-4294967295",
          "19",
          1096886543,
        ],
        [
          "F-20417",
          "20 45 22 5 39 27 13",
          1965117171,
        ],
        [
          "F-4294967295",
          "17 28 36 22 18 24 46",
          1466424105,
        ],
        [
          "S1-20417",
          "24 62 94 56 14 78",
          3230297826,
        ],
        [
          "S1-4294967295",
          "19 57 18 15 33 98",
          724368082,
        ],
        [
          "S2-20417",
          "24 62 94 56 14 78",
          3230297826,
        ],
        [
          "S2-4294967295",
          "19 57 18 15 33 98",
          724368082,
        ],
        [
          "P-20417",
          "comet 8",
          861257845,
        ],
        [
          "P-4294967295",
          "comet 5",
          1988702159,
        ],
        [
          "T-20417",
          "comet 8",
          1685457033,
        ],
        [
          "T-4294967295",
          "comet 5",
          2968960577,
        ],
      ]
    `)
  })
})

describe('a chosen deal', () => {
  it('brings no points, is in no statistics, and never comes with points later', () => {
    const storage = memory()
    const game = start(storage)
    game.playDeal(CHOSEN)
    expect(game.state).toMatchObject({ deal: won.deal, chosen: true, phase: 'playing' })
    expect(gainOf(game.state)).toBe(0)
    expect(game.state.record.seen).toEqual([])
    win(game)
    expect(game.state.phase).toBe('won')
    expect(game.state.record).toMatchObject({ wins: [], lines: [], seen: [won.deal] })
    expect(scoreOf(game.kind, game.state.record.wins)).toBe(0)
    game.newDeal()
    expect(game.state).toMatchObject({ deal: 77, chosen: false, again: false })
  })
  it('is still a chosen one after a reload, a retry, and another game', () => {
    const storage = memory()
    const game = start(storage)
    game.playDeal({ game: 'spider', mode: 2, deal: 20417 })
    game.move(game.legalMoves()[0]!)
    expect(start(storage).state).toMatchObject({ game: 'spider', mode: 2, deal: 20417, chosen: true, level: null })
    game.switchTo('klondike')
    game.switchTo('spider')
    expect(game.state.chosen).toBe(true)
    game.giveUp()
    game.tryAgain()
    expect(game.state).toMatchObject({ deal: 20417, chosen: true })
    expect(game.state.record.lines).toEqual([])
  })
  it('gets its level when it is measured, unless another deal lies there by then', async () => {
    let answer: (level: Level | null) => void = () => {}
    const storage = memory()
    const game = start(storage, () => new Promise((resolve) => { answer = resolve }))
    game.playDeal(CHOSEN)
    expect(game.state.level).toBeNull()
    answer('hard')
    await vi.advanceTimersByTimeAsync(0)
    expect(game.state.level).toBe('hard')
    expect(start(storage).state.level).toBe('hard')
    game.playDeal({ ...CHOSEN, deal: 5 })
    game.newDeal()
    answer('medium')
    await vi.advanceTimersByTimeAsync(0)
    expect(game.state.level).toBe('easy')
  })
  it('knows whether a game stands in its way', () => {
    const game = start()
    expect(game.isRunning()).toBe(false)
    game.draw()
    expect(game.isRunning()).toBe(true)
    game.switchTo('spider')
    expect([game.isRunning(), game.isRunning('klondike'), game.isRunning('freecell')]).toEqual([false, true, false])
  })
})

it('a friend gets the deal and the link, and after a win how it went', () => {
  const game = start()
  game.playDeal(CHOSEN)
  const link = `https://symphonic-navigator.github.io/liberty-solitaire/#K1-${won.deal}`
  expect(shareText(texts.en, game.state, 5000)).toBe(`Liberty Solitaire, Klondike, Draw 1, deal K1-${won.deal}.\n${link}`)
  win(game)
  expect(shareText(texts.en, game.state, 252_000)).toBe(`Liberty Solitaire, Klondike, Draw 1, deal K1-${won.deal}. Won in 4:12 with ${game.state.session.at} moves.\n${link}`)
})
