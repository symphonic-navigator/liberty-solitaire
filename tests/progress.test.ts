import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, totalOf, type Storage } from '../src/app/game'
import { mergeRecords, readProgress, summaryOf, writeProgress, type Progress } from '../src/app/progress'
import { EMPTY_RECORD } from '../src/app/record'
import type { Move } from '../src/engine/table'
import { MADE_UP } from './support/made-up-lines'
import won from './support/won-game.json'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
let now = 1_000_000
const start = (storage: Storage = memory(), deals: number[] = []) =>
  new Game({ storage, nextDeal: ({ level }) => ({ deal: deals.shift() ?? 500 + Math.floor(now / 1000), level, again: false }), now: () => now })

/** Somebody who has won Klondike, given up FreeCell, and has Spider and Klondike lying there. */
function player(storage = memory()) {
  const game = start(storage, [won.deal])
  for (const move of won.moves as Move[]) { now += 1000; game.tick(); game.move(move) }
  game.finish(); game.finish()
  game.newDeal()
  game.draw()
  game.switchTo('freecell')
  game.move(game.legalMoves()[0]!)
  game.giveUp()
  game.newDeal()
  game.switchTo('spider')
  game.move(game.legalMoves()[0]!)
  vi.runAllTimers()
  return game
}
const read = (text: string) => {
  const progress = readProgress(text)
  if (typeof progress === 'string') throw new Error(progress)
  return progress
}
const IDS = ['klondike', 'freecell', 'spider'] as const

beforeEach(() => { vi.useFakeTimers(); now = 1_000_000 })
afterEach(() => void vi.useRealTimers())

describe('keeping progress', () => {
  it('brings everything back on a device that has nothing', () => {
    const mine = player()
    const text = writeProgress(mine.progress())
    const other = start()
    other.addProgress(read(text))
    for (const id of IDS) {
      expect(other.recordOf(id)).toEqual(mine.recordOf(id))
      mine.switchTo(id)
      other.switchTo(id)
      if (id === 'freecell') continue // Nothing was begun there.
      expect(other.state.session).toEqual(mine.state.session)
      expect(other.state.deal).toBe(mine.state.deal)
    }
    expect(totalOf(other.state)).toBe(totalOf(mine.state))
    expect(totalOf(other.state)).toBe(1000)
  })
  it('twice is the same as once, also on the device it came from', () => {
    const storage = memory()
    const mine = player(storage)
    const progress = read(writeProgress(mine.progress()))
    const before = { ...storage.data }
    mine.addProgress(progress)
    expect(IDS.map((id) => JSON.parse(storage.data[`liberty-solitaire/${id === 'klondike' ? '' : `${id}/`}record`]!)))
      .toEqual(IDS.map((id) => JSON.parse(before[`liberty-solitaire/${id === 'klondike' ? '' : `${id}/`}record`]!)))
    const there = memory()
    const other = start(there)
    other.addProgress(progress)
    const once = { ...there.data }
    other.addProgress(progress)
    expect(there.data).toEqual(once)
  })
  it('never replaces a running game, and doesn’t bring back one that was finished here', () => {
    const mine = player()
    const progress = read(writeProgress(mine.progress()))
    const other = start(memory(), [42])
    other.draw()
    other.addProgress(progress)
    expect(other.state).toMatchObject({ deal: 42, session: { at: 1 } })
    mine.giveUp()
    mine.newDeal()
    const { deal } = mine.state
    mine.addProgress(progress)
    expect(mine.state.deal).toBe(deal)
  })
  it('leaves the settings alone', () => {
    const mine = player()
    mine.change({ language: 'fr', leftHanded: true })
    const other = start()
    other.change({ language: 'it' })
    other.addProgress(read(writeProgress(mine.progress())))
    expect(other.state.settings).toMatchObject({ language: 'it', leftHanded: false })
  })
  it('tells first what is in it', () => {
    expect(summaryOf(player().progress())).toEqual({ games: 2, score: 1000 })
  })
})

describe('reading refuses as a whole', () => {
  const good = () => JSON.parse(writeProgress(player().progress())) as Record<string, any>
  it.each<[string, (data: Record<string, any>) => unknown, 'bad' | 'newer']>([
    ['another file', () => ({ name: 'package' }), 'bad'],
    ['no object', () => 7, 'bad'],
    ['a broken win', (d) => { d.records.klondike.wins[0].deal = 'x'; return d }, 'bad'],
    ['a broken line', (d) => { d.records.freecell.lines[0].moves = -1; return d }, 'bad'],
    ['missing lines', (d) => { delete d.records.klondike.lines; return d }, 'bad'],
    ['an impossible move', (d) => { d.games.klondike.moves[0] = { from: 'sun', to: 'moon', count: 9 }; return d }, 'bad'],
    ['no date', (d) => { delete d.savedAt; return d }, 'bad'],
    ['a newer version', (d) => ({ ...d, version: 2 }), 'newer'],
    ['a game that came later', (d) => { d.records.tarot = {}; return d }, 'newer'],
  ])('%s', (_, change, answer) => {
    expect(readProgress(JSON.stringify(change(good())))).toBe(answer)
  })
  it('half a file', () => {
    const text = writeProgress(player().progress())
    expect(readProgress(text.slice(0, -5))).toBe('bad')
    expect(readProgress('')).toBe('bad')
  })
  it('but not a field that another part has added, nor a running game whose rules have changed', () => {
    const data = good()
    data.challenges = { '2027-01-02': true }
    data.games.spider.version = 99
    const progress = readProgress(JSON.stringify(data)) as Progress
    expect(progress.records.klondike).toBeDefined()
    expect(progress.games.spider).toBeUndefined()
    expect(progress.games.klondike).toBeDefined()
  })
})

describe('putting two records together', () => {
  const some = { ...EMPTY_RECORD, lines: MADE_UP.slice(0, 7), seen: [1, 2], played: 12, won: 7 }
  const others = { ...EMPTY_RECORD, lines: MADE_UP.slice(4), seen: [2, 3], played: 9, won: 8 }
  it('takes each thing once, and of the old totals the larger ones', () => {
    const all = mergeRecords(some, others)
    expect(all.lines.map((line) => line.at)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(all).toMatchObject({ seen: [1, 2, 3], played: 12, won: 7 })
    expect(mergeRecords(all, others)).toEqual(all)
  })
  it('knows afterwards what either of them knew about a deal', () => {
    const [line] = MADE_UP.filter((one) => one.winnable === 'unknown')
    const wiser = { ...line!, winnable: 'no' as const }
    for (const [a, b] of [[line!, wiser], [wiser, line!]]) expect(mergeRecords({ ...EMPTY_RECORD, lines: [a!] }, { ...EMPTY_RECORD, lines: [b!] }).lines).toEqual([wiser])
  })
  it('doesn’t bring back what was counted before a new beginning', () => {
    const anew = { ...EMPTY_RECORD, since: 8 }
    expect(mergeRecords(anew, some)).toMatchObject({ lines: [], played: 0, won: 0, since: 8, seen: [1, 2] })
    expect(mergeRecords(others, anew).lines.map((line) => line.at)).toEqual([8, 9, 10, 11, 12])
  })
})
