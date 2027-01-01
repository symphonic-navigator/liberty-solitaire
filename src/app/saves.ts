import { begin, play, type Session } from '../engine/session'
import type { Move } from '../engine/table'
import { klondike, type Draw } from '../rules/klondike/rules'
import { isLevel, type Level } from './deals'
import { isLanguage, type Language } from './languages'
import type { GameRecord, Win } from './record'

/** Both may throw: a browser can refuse to keep anything. */
export interface Storage {
  get(key: string): string | null
  set(key: string, value: string): void
}

export interface SavedGame {
  readonly deal: number
  readonly draw: Draw
  readonly session: Session
  /** Whether this deal is in the statistics already. */
  readonly counted: boolean
  /** Missing in a game from before there were levels. */
  readonly level?: Level
  readonly solvable: boolean
  readonly again: boolean
}

export interface Settings {
  /** For the next deal. */
  readonly draw: Draw
  readonly level: Level
  /** Only deals that can be won, without points. */
  readonly solvable: boolean
  /** Null follows the system. */
  readonly language: Language | null
  readonly music: boolean
  /** From 0 to 1. */
  readonly volume: number
  /** The volume of the sounds, from 0, which is off, to 1. */
  readonly sounds: number
}

const KEY = { game: 'liberty-solitaire/game', record: 'liberty-solitaire/record', settings: 'liberty-solitaire/settings' }

const isDraw = (x: unknown): x is Draw => x === 1 || x === 3
const isCount = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0
const isShare = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= 1
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null
const isMove = (x: unknown): x is Move =>
  isObject(x) && typeof x.from === 'string' && typeof x.to === 'string' && isCount(x.count)

function readWin(x: unknown): Win[] {
  if (!isObject(x) || !isCount(x.deal) || !isDraw(x.draw) || typeof x.at !== 'number') return []
  const { deal, draw, at, level, solvable } = x
  return [{ deal, draw, at, ...(isLevel(level) && { level }), ...(solvable === true && { solvable }) }]
}

function parse(text: string | null): unknown {
  try {
    return text === null ? undefined : JSON.parse(text)
  } catch {
    return undefined
  }
}

/** Plays a saved game again from its moves. Null if anything about it is odd. */
function replay(data: unknown): SavedGame | null {
  if (!isObject(data) || data.rules !== klondike.id || data.version !== klondike.version) return null
  const { deal, draw, moves, at, counted, level, solvable, again } = data
  if (!isCount(deal) || !isDraw(draw) || !Array.isArray(moves) || !isCount(at) || at > moves.length) return null
  let all = begin(klondike.deal(deal, { draw }))
  let now = all
  for (const move of moves) {
    const steps = isMove(move) && klondike.steps(all.table, move, { draw })
    if (!steps) return null
    all = play(all, move, steps)
    if (all.at === at) now = all
  }
  return {
    deal, draw, session: { ...now, played: all.played }, counted: counted === true,
    ...(isLevel(level) && { level }), solvable: solvable === true, again: again === true,
  }
}

export class Saves {
  /** True once the browser refused to keep something. */
  refused = false

  constructor(private readonly storage: Storage) {}

  private read(key: string): string | null {
    try {
      return this.storage.get(key)
    } catch {
      this.refused = true
      return null
    }
  }

  private write(key: string, value: string) {
    try {
      this.storage.set(key, value)
    } catch {
      this.refused = true
    }
  }

  game(): SavedGame | null {
    const text = this.read(KEY.game)
    if (!text) return null
    const game = replay(parse(text))
    if (!game) this.write(KEY.game + '-broken', text)
    return game
  }

  keepGame(game: SavedGame | null) {
    if (!game) return this.write(KEY.game, '')
    const { session, ...rest } = game
    const moves = session.played.map((p) => p.move)
    this.write(KEY.game, JSON.stringify({ rules: klondike.id, version: klondike.version, ...rest, at: session.at, moves }))
  }

  record(): GameRecord | null {
    const data = parse(this.read(KEY.record))
    if (!isObject(data) || !Array.isArray(data.wins) || !isCount(data.played) || !isCount(data.won)) return null
    const { played, won, wins, solvablePlayed, seen } = data
    return {
      played, won, wins: wins.flatMap(readWin),
      solvablePlayed: isCount(solvablePlayed) ? solvablePlayed : 0,
      seen: Array.isArray(seen) ? seen.filter(isCount) : [],
    }
  }

  /** Changes the record as it is now, which another window may have written. */
  changeRecord(known: GameRecord, change: (record: GameRecord) => GameRecord): GameRecord {
    const next = change(this.record() ?? known)
    this.write(KEY.record, JSON.stringify(next))
    return next
  }

  settings(): Settings {
    const data = parse(this.read(KEY.settings))
    const from = isObject(data) ? data : {}
    const { draw, level, solvable, language, music, volume, sounds } = from
    return {
      draw: isDraw(draw) ? draw : 1,
      level: isLevel(level) ? level : 'easy',
      solvable: solvable === true,
      language: isLanguage(language) ? language : null,
      music: music !== false,
      volume: isShare(volume) ? volume : 0.6,
      // Who had switched the music off before there were sounds wants it quiet.
      sounds: isShare(sounds) ? sounds : music === false ? 0 : 0.6,
    }
  }

  keepSettings(settings: Settings) {
    this.write(KEY.settings, JSON.stringify(settings))
  }
}
