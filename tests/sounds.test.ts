import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../src/app/game'
import { cuesOf } from '../src/app/sound/cues'
import { pitchOf, RATE, render, type Sound } from '../src/app/sound/synth'
import type { Move } from '../src/engine/table'
import { HOUSES, klondike } from '../src/rules/klondike/rules'
import { LOST_DEAL, playHastily } from './support/hasty'
import won from './support/won-game.json'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const moves = won.moves as Move[]
function start(deal = won.deal) {
  const data: Record<string, string> = {}
  return new Game({
    storage: { get: (key) => data[key] ?? null, set: (key, value) => void (data[key] = value) },
    nextDeal: ({ level }) => ({ deal, level, again: false }), now: () => 0,
  })
}
/** The names of the sounds while something happens. */
function heard(game: Game, act: () => void): string[] {
  let before: GameState = game.state
  const all: string[] = []
  const stop = game.subscribe(() => {
    all.push(...cuesOf(before, game.state).map((cue) => cue.sound))
    before = game.state
  })
  act()
  stop()
  return all
}
const isHome = (move: Move) => (HOUSES as readonly string[]).includes(move.to)

describe('what a move sounds like', () => {
  it('each move of a whole game has its sound, and undo and redo have no notes', () => {
    const game = start()
    for (const move of moves) {
      const steps = klondike.steps(game.state.session.table, move, { draw: 1 })!
      const turns = steps.some((s) => s.kind === 'turn')
      const sounds = heard(game, () => game.move(move))
      if (move.to === 'stock') expect(sounds).toEqual(['riffle'])
      else if (move.from === 'stock') expect(sounds).toEqual(['slide'])
      else if (isHome(move)) expect(sounds).toContain(`tower-${move.to}-${game.state.session.table[move.to]!.length}`)
      else expect(sounds.filter((s) => s === 'put')).toHaveLength(move.count)
      expect(sounds.includes('flip')).toBe(turns)
      for (const sound of [heard(game, () => game.undo()), heard(game, () => game.redo())]) {
        expect(sound.length).toBeGreaterThan(0)
        expect(sound.join()).not.toMatch(/tower|chord/)
      }
    }
  })
  it('auto-resolve plays each floor once, up to four chords', () => {
    const game = start()
    moves.forEach((m) => game.move(m))
    const high = (house: string) => game.state.session.table[house]!.length
    const missing = HOUSES.reduce((sum, house) => sum + 13 - high(house), 0)
    const sounds = heard(game, () => { game.finish(); vi.runAllTimers() })
    expect(new Set(sounds.filter((s) => s.startsWith('tower'))).size).toBe(missing)
    expect(sounds.filter((s) => s.startsWith('tower'))).toHaveLength(missing)
    expect(sounds.filter((s) => s.startsWith('chord')).sort()).toEqual(HOUSES.map((h) => `chord-${h}`).sort())
  })
  it('a jump to the end rings out without playing every note at once', () => {
    const game = start()
    moves.forEach((m) => game.move(m))
    game.finish()
    const sounds = heard(game, () => game.finish())
    expect(game.state.phase).toBe('won')
    expect(sounds.length).toBeLessThanOrEqual(4)
    expect(sounds.every((s) => s.startsWith('chord'))).toBe(true)
  })
  it('hints, a refused move and a new deal', () => {
    const game = start()
    expect(heard(game, () => game.hint())).toEqual(['hint'])
    expect(heard(game, () => void game.move({ from: 'column1', to: 'column1', count: 1 }))).toEqual([])
    expect(heard(game, () => game.change({ volume: 0.3 }))).toEqual([])
    expect(heard(game, () => game.newDeal())).toEqual([])
  })
  it('the lights go out once, when the game is lost or given up', () => {
    const game = start(LOST_DEAL)
    const dark = heard(game, () => { for (const move of playHastily(LOST_DEAL)) game.move(move); vi.runAllTimers() }).filter((s) => s === 'dark')
    expect(game.state.lost).toBe(true)
    expect(dark).toHaveLength(1)
    expect(heard(game, () => game.giveUp())).toEqual([])
    const other = start()
    other.move(moves[0]!)
    expect(heard(other, () => other.giveUp())).toEqual(['dark'])
  })
})

describe('the sounds themselves', () => {
  const plain: Sound[] = ['pick', 'put', 'deal', 'slide', 'riffle', 'flip', 'hint', 'hint-none', 'dark', 'bell', 'doors-open', 'doors-close', 'rocket']
  const notes: Sound[] = HOUSES.flatMap((h) => [`tower-${h}-1`, `tower-${h}-13`, `chord-${h}`] as const)
  it.each([...plain, ...notes])('%s is clean: no gaps, no click at its end, not too loud', (sound) => {
    const samples = render(sound)
    expect(samples.every(Number.isFinite)).toBe(true)
    const peak = samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
    expect(peak).toBeGreaterThan(0.1)
    expect(peak).toBeLessThan(0.45)
    expect(Math.abs(samples[0]!)).toBeLessThan(0.1)
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001)
    // The loudest 0.4 seconds, which is how loudness is measured. The songs have about -15.
    const window = Math.round(0.4 * RATE)
    let most = 0
    for (let from = 0; from === 0 || from + window <= samples.length; from += window / 4) {
      const part = samples.slice(Math.round(from), Math.round(from) + window)
      most = Math.max(most, part.reduce((sum, x) => sum + x * x, 0) / window)
    }
    expect(10 * Math.log10(most)).toBeLessThan(-17)
  })
  it('the same version is always the same, another one is not', () => {
    expect(render('put', 1)).toEqual(render('put', 1))
    expect(render('put', 1)).not.toEqual(render('put', 2))
  })
  it('each floor sounds higher than the one below', () => {
    for (let floor = 2; floor <= 13; floor++) expect(pitchOf(floor)).toBeGreaterThan(pitchOf(floor - 1))
    expect(pitchOf(6)).toBeCloseTo(2 * pitchOf(1))
  })
})
