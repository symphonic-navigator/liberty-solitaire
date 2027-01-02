import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { challengeOf, CHALLENGED, LISTS } from '../src/app/challenges'
import { dayOf, FIRST_DAY, indexOf, isDay, isOpen, monthAfter, weeksOf } from '../src/app/challenges/days'
import { progressOf } from '../src/app/challenges/goals'
import { DEALS_PER_ENTRY, GOAL_KINDS } from '../src/app/challenges/list'
import { readAddress } from '../src/app/address'
import { readProgress, writeProgress, type Progress } from '../src/app/progress'
import { balanceOf, Game, totalOf, type Storage } from '../src/app/game'
import { kindOf } from '../src/app/games'
import type { GameId } from '../src/app/games/kind'
import type { Move } from '../src/engine/table'

const memory = (data: Record<string, string> = {}): Storage & { data: Record<string, string> } => ({
  data, get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value),
})
const start = (storage: Storage = memory()) =>
  new Game({ storage, nextDeal: ({ level }) => ({ deal: 77, level, again: false }), now: () => 1000 })

const dayAt = (index: number) => new Date(Date.UTC(2027, 0, 1 + index, 12)).toISOString().slice(0, 10)
/** The first day on which a game asks for this. */
const dayWith = (game: GameId, goal: (typeof GOAL_KINDS)[number]) => dayAt(LISTS[game]!.findIndex((e) => GOAL_KINDS[e[3]!] === goal))
/** A win of the solver, as somebody would play it. */
function winOf(game: Game): readonly Move[] {
  const { mode, session } = game.state
  const search = game.kind.searchWin(session.table, mode, 1_000_000)
  let step = search.next()
  while (!step.done) step = search.next()
  if (step.value.answer !== 'yes') throw new Error('no win')
  return step.value.moves
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('days', () => {
  it('go by the clock of the device', () => {
    expect(dayOf(new Date(2027, 0, 2, 0, 0))).toBe('2027-01-02')
    expect(dayOf(new Date(2027, 0, 1, 23, 59, 59))).toBe('2027-01-01')
  })
  it('are counted without gaps, when the clocks change and in leap years', () => {
    expect([FIRST_DAY, '2027-03-28', '2027-03-29', '2028-02-29', '2028-03-01', '2029-09-26'].map(indexOf)).toEqual([0, 86, 87, 424, 425, 999])
  })
  it('are real days', () => {
    expect(['2027-02-28', '2028-02-29'].every(isDay)).toBe(true)
    expect(['2027-02-29', '2027-13-01', '2027-1-1', 'K3-20417', '', null, 5].some(isDay)).toBe(false)
  })
  it('open once they have come, and stay open', () => {
    expect(['2026-12-31', '2027-01-01', '2027-06-30', '2027-07-01', '2027-07-02'].map((day) => isOpen(day, '2027-07-01'))).toEqual([false, true, true, true, false])
  })
  it('fill a month from Monday to Sunday', () => {
    const weeks = weeksOf('2027-01')
    expect(weeks[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(weeks.flat().filter(Boolean)).toHaveLength(31)
    expect(weeksOf('2027-02')).toHaveLength(4)
    expect([monthAfter('2027-01', -1), monthAfter('2027-12', 1)]).toEqual(['2026-12', '2028-01'])
  })
})

describe('the list', () => {
  it.each(CHALLENGED)('%s has a thousand, all well formed', (game) => {
    const list = LISTS[game]!
    expect(list).toHaveLength(1000)
    const kind = kindOf(game)
    for (const [k, mode, level, goal, n] of list) {
      expect(k).toBeLessThan(DEALS_PER_ENTRY)
      expect(kind.modes).toContain(mode)
      expect([0, 1, 2]).toContain(level)
      if (GOAL_KINDS[goal!] === 'win') expect(n).toBeUndefined()
      else expect(n).toBeGreaterThan(1)
    }
    expect(new Set(list.map((e) => e[3])).size).toBe(3)
  })
  it('never changes what was published', () => {
    // Should this ever fail, don't change the numbers here: friends would play different things on the same day.
    expect(CHALLENGED.map((game) => [game, LISTS[game]!.slice(0, 1000).flat().reduce((sum, n) => (Math.imul(sum, 31) + n) | 0, 7)])).toMatchInlineSnapshot(`
      [
        [
          "klondike",
          -1043882671,
        ],
        [
          "freecell",
          -1252901464,
        ],
        [
          "spider",
          -886911153,
        ],
        [
          "pyramid",
          -294335896,
        ],
        [
          "tripeaks",
          1769369409,
        ],
      ]
    `)
  })
  it('begins again after the last one', () => {
    expect(challengeOf(dayAt(1000), 'klondike')).toEqual(challengeOf(FIRST_DAY, 'klondike'))
    expect(challengeOf('2026-12-31', 'klondike')).toBeNull()
  })
  it.each(CHALLENGED)('%s: goals that ask for a win or a part are reached by a win', (game) => {
    for (let i = 0; i < 1000; i += 125) {
      const { deal, mode, goal } = challengeOf(dayAt(i), game)!
      const kind = kindOf(game)
      const at = start()
      at.startChallenge(dayAt(i), game)
      expect([at.state.deal, at.state.mode]).toEqual([deal, mode])
      if (goal.kind !== 'moves') expect(progressOf(kind, goal, kind.deal(deal, mode), 0).reached).toBe(false)
      for (const move of winOf(at)) at.move(move)
      expect(at.state.phase).toBe('won')
      expect(at.state.challenge!.progress.reached).toBe(goal.kind !== 'moves' || at.state.session.at <= goal.most)
    }
  })
})

describe('playing a challenge', () => {
  it('leaves everything else as it was', () => {
    const storage = memory()
    const game = start(storage)
    game.draw()
    const { session, record } = game.state
    const score = totalOf(game.state)
    const day = dayWith('freecell', 'win')
    game.startChallenge(day, 'freecell')
    expect(game.state.game).toBe('freecell')
    for (const move of winOf(game)) game.move(move)
    expect(game.state.phase).toBe('won')
    expect(game.state.marks).toEqual({ freecell: [day] })
    expect(game.state.record.wins).toEqual([])
    expect(game.state.record.played).toBe(0)
    game.newDeal()
    expect(game.state.game).toBe('klondike')
    expect(game.state.challenge).toBeNull()
    expect(game.state.session.table).toEqual(session.table)
    expect(game.state.record).toEqual(record)
    expect(totalOf(game.state)).toBe(score)
  })
  it('is no game of Vegas, and a game of Vegas behind it keeps its money', () => {
    const game = start()
    game.change({ vegas: true })
    game.newDeal()
    game.draw()
    expect(game.state.vegas).toBe(true)
    const balance = balanceOf(game.state)
    game.startChallenge(dayWith('klondike', 'win'), 'klondike')
    expect(game.state.vegas).toBe(false)
    for (const move of winOf(game)) game.move(move)
    expect(game.state.phase).toBe('won')
    expect(game.state.vegasGames).toEqual([])
    game.newDeal()
    expect(game.state.vegas).toBe(true)
    expect(game.state.session.at).toBe(1)
    expect(balanceOf(game.state)).toBe(balance)
  })

  it('is there after a reload, and waits once it was left', () => {
    const storage = memory()
    const game = start(storage)
    const day = dayWith('klondike', 'win')
    game.startChallenge(day, 'klondike')
    game.draw()
    const { table } = game.state.session
    const again = start(storage)
    expect(again.state.challenge).toMatchObject({ day })
    expect(again.state.session.table).toEqual(table)
    again.stopChallenge()
    expect(again.state.challenge).toBeNull()
    expect(again.state.begun).toEqual({ day, game: 'klondike' })
    const later = start(storage)
    expect(later.state.challenge).toBeNull()
    later.startChallenge(day, 'klondike')
    expect(later.state.session.table).toEqual(table)
    later.startChallenge(day, 'klondike', true)
    expect(later.state.session.at).toBe(0)
  })
  it('leaves no trace if no move was made', () => {
    const game = start()
    game.startChallenge(FIRST_DAY, 'klondike')
    game.stopChallenge()
    expect(game.state.begun).toBeNull()
  })
  it('counts moves, says when there are too many, and takes them back', () => {
    const game = start()
    const day = dayWith('klondike', 'moves')
    game.startChallenge(day, 'klondike')
    const { goal } = game.state.challenge!
    const most = goal.kind === 'moves' ? goal.most : 0
    for (let i = 0; i < most; i++) game.draw()
    expect(game.state.challenge!.progress).toEqual({ done: most, all: most, reached: false, over: false })
    game.draw()
    expect(game.state.challenge!.progress.over).toBe(true)
    game.undo()
    expect(game.state.challenge!.progress.over).toBe(false)
  })
  it('a win with too many moves brings no mark, and the deal can be tried again', () => {
    const game = start()
    const day = dayWith('klondike', 'moves')
    game.startChallenge(day, 'klondike')
    const moves = winOf(game)
    const { goal } = game.state.challenge!
    for (let i = 0; i < (goal.kind === 'moves' ? goal.most : 0); i++) {
      // To and fro with the stock until it is as before, so that the win still fits.
      game.draw()
    }
    while (game.state.session.table.stock!.length !== 24) game.draw()
    for (const move of moves) expect(game.move(move)).toBe(true)
    expect(game.state.phase).toBe('won')
    expect(game.state.marks).toEqual({})
    game.tryAgain()
    expect(game.state).toMatchObject({ phase: 'playing', challenge: { day }, session: { at: 0 } })
  })
  it('tells once that a part is done, and the mark stays after Undo', () => {
    const storage = memory()
    const game = start(storage)
    const day = dayWith('freecell', 'part')
    game.startChallenge(day, 'freecell')
    for (const move of winOf(game)) if (!game.state.challenge!.sign) game.move(move)
    expect(game.state.phase).toBe('playing')
    expect(game.state.marks).toEqual({ freecell: [day] })
    game.undo()
    expect(game.state.challenge!.sign).toBe(false)
    game.redo()
    expect(game.state.challenge!.sign).toBe(false)
    expect(start(storage).state.marks).toEqual({ freecell: [day] })
  })
  it('remembers the game that was played last, whatever is set meanwhile', () => {
    const storage = memory()
    const game = start(storage)
    game.startChallenge(FIRST_DAY, 'spider')
    game.change({ volume: 0.1 })
    game.stopChallenge()
    expect(game.state.game).toBe('klondike')
    expect(game.state.settings.volume).toBe(0.1)
  })
  it('waits behind the tutorial', () => {
    const game = start()
    game.startChallenge(FIRST_DAY, 'freecell')
    game.move(game.legalMoves()[0]!)
    const { table } = game.state.session
    game.teach()
    game.stopTeaching()
    expect(game.state.challenge).toMatchObject({ day: FIRST_DAY })
    expect(game.state.session.table).toEqual(table)
  })
  it('marks go along with the progress, and loading only adds some', () => {
    const marked = (marks: object) => memory({ 'liberty-solitaire/challenges': JSON.stringify({ marks }) })
    const file = readProgress(writeProgress(start(marked({ klondike: ['2027-01-02'], spider: ['2027-01-01'] })).progress())) as Progress
    const game = start(marked({ klondike: ['2027-01-01'] }))
    game.startChallenge('2027-01-03', 'klondike')
    game.draw()
    const { table } = game.state.session
    for (let twice = 0; twice < 2; twice++) game.addProgress(file)
    expect(game.state.marks).toEqual({ klondike: ['2027-01-01', '2027-01-02'], spider: ['2027-01-01'] })
    // The challenge on the table stays there.
    expect(game.state.challenge).toMatchObject({ day: '2027-01-03' })
    expect(game.state.session.table).toEqual(table)
  })
  it('a deal chosen by its number takes the place of the challenge, which waits', () => {
    const game = start()
    game.startChallenge('2027-01-03', 'klondike')
    game.draw()
    expect(game.isRunning('klondike')).toBe(false)
    game.playDeal({ game: 'klondike', mode: 1, deal: 5 })
    expect(game.state).toMatchObject({ challenge: null, deal: 5, chosen: true, begun: { day: '2027-01-03' } })
  })
  it('a link leads to a day or to a deal', () => {
    expect(['#2027-01-02', '#2027-02-30', '#K3-5', ''].map(readAddress)).toEqual(['2027-01-02', null, { game: 'klondike', mode: 3, deal: 5 }, null])
  })
  it.each(['nonsense', '{"rules":"klondike","day":"2027-01-01"}', '{"rules":"klondike","version":1,"day":"2027-01-01","deal":5,"draw":1,"moves":[],"at":0,"running":true}'])('starts without a damaged one: %s', (text) => {
    const game = start(memory({ 'liberty-solitaire/challenge': text, 'liberty-solitaire/challenges': '{"marks":{"klondike":["2027-01-01","x",3]}}' }))
    expect(game.state.challenge).toBeNull()
    expect(game.state.marks).toEqual({ klondike: ['2027-01-01'] })
  })
})
