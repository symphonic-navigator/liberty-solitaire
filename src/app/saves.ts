import { begin, play, type Session } from '../engine/session'
import type { Move } from '../engine/table'
import { isLevel, type Level } from './deals/list'
import { isGame, kindOf } from './games'
import type { GameId, Kind } from './games/kind'
import { isLanguage, type Language } from './languages'
import { isSpeed, type Speed } from './motion'
import type { GameRecord, Line, Win } from './record'
import type { VegasGame } from './vegas'

/** Both may throw: a browser can refuse to keep anything. */
export interface Storage {
  get(key: string): string | null
  set(key: string, value: string): void
}

export interface SavedGame {
  readonly deal: number
  readonly mode: number
  readonly session: Session
  /** Whether this deal is in the statistics already. */
  readonly counted: boolean
  /** Missing in a game from before there were levels. */
  readonly level?: Level
  readonly solvable: boolean
  readonly again: boolean
  readonly vegas: boolean
  /** Milliseconds played. Null in a game that began before there was a clock. */
  readonly time: number | null
}

/** What is set for the next deal of one game. */
interface OwnSettings {
  readonly mode: number
  readonly level: Level
  /** Only deals that can be won, without points. */
  readonly solvable: boolean
  /** Klondike for money. */
  readonly vegas: boolean
  /** The tutorial was offered already. */
  readonly taught: boolean
}
interface SharedSettings {
  /** Null follows the system. */
  readonly language: Language | null
  readonly music: boolean
  /** From 0 to 1. */
  readonly volume: number
  /** The volume of the sounds, from 0, which is off, to 1. */
  readonly sounds: number
  /** One click sends a card to its most likely place. Null: the player has not chosen yet, so it is the start value. */
  readonly oneClick: boolean | null
  readonly speed: Speed
  readonly leftHanded: boolean
  /** Otherwise as the system wants it. */
  readonly highContrast: boolean
  /** Shows time and moves. */
  readonly counters: boolean
}
export type Settings = OwnSettings & SharedSettings

// Klondike was there first, so its names have no game in them.
const keyOf = (id: GameId, what: 'game' | 'record') => `liberty-solitaire/${id === 'klondike' ? '' : `${id}/`}${what}`
const SETTINGS = 'liberty-solitaire/settings'
const VEGAS = 'liberty-solitaire/vegas'
/** What the mode is called in what is saved. */
const modeName = (id: GameId) => (id === 'klondike' ? 'draw' : 'mode')

const isCount = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0
const isShare = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= 1
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null
const isMode = (kind: Kind, x: unknown): x is number => kind.modes.includes(x as number)
const isMove = (x: unknown): x is Move =>
  isObject(x) && typeof x.from === 'string' && typeof x.to === 'string' && isCount(x.count)

function readWin(kind: Kind, x: unknown): Win[] {
  if (!isObject(x)) return []
  const { [modeName(kind.id)]: mode, deal, at, level, solvable } = x
  if (!isCount(deal) || !isMode(kind, mode) || typeof at !== 'number') return []
  return [{ deal, mode, at, ...(isLevel(level) && { level }), ...(solvable === true && { solvable }) }]
}
function readVegas(x: unknown): VegasGame[] {
  if (!isObject(x)) return []
  const { deal, draw, home, at } = x
  if (!isCount(deal) || !isMode(kindOf('klondike'), draw) || !isCount(home) || home > 52 || typeof at !== 'number') return []
  return [{ deal, mode: draw, home, at }]
}
const writeWin = ({ id }: Kind, { mode, ...rest }: Win) => ({ ...rest, [modeName(id)]: mode })

function readLine(kind: Kind, x: unknown): Line[] {
  if (!isObject(x)) return []
  const { deal, mode, level, at, won, winnable, time, moves, solvable } = x
  if (!isCount(deal) || !isMode(kind, mode) || !isLevel(level) || typeof at !== 'number' || typeof won !== 'boolean') return []
  if (typeof time !== 'number' || time < 0 || !isCount(moves)) return []
  return [{ deal, mode, level, at, won, winnable: winnable === 'yes' || winnable === 'no' ? winnable : 'unknown', time, moves, ...(solvable === true && { solvable }) }]
}

function parse(text: string | null): unknown {
  try {
    return text === null ? undefined : JSON.parse(text)
  } catch {
    return undefined
  }
}

/** Plays a saved game again from its moves. Null if anything about it is odd. */
function replay(kind: Kind, data: unknown): SavedGame | null {
  if (!isObject(data) || data.rules !== kind.id || data.version !== kind.version) return null
  const { [modeName(kind.id)]: mode, deal, moves, at, counted, level, solvable, again, vegas, time } = data
  if (!isCount(deal) || !isMode(kind, mode) || !Array.isArray(moves) || !isCount(at) || at > moves.length) return null
  let all = begin(kind.deal(deal, mode))
  let now = all
  for (const move of moves) {
    const steps = isMove(move) && kind.steps(all.table, move, mode)
    if (!steps) return null
    all = play(all, move, steps)
    if (all.at === at) now = all
  }
  return {
    deal, mode, session: { ...now, played: all.played }, counted: counted === true,
    ...(isLevel(level) && { level }), solvable: solvable === true, again: again === true,
    vegas: kind.id === 'klondike' && vegas === true,
    time: typeof time === 'number' && time >= 0 ? time : counted === true ? null : 0,
  }
}

export class Saves {
  /** True once the browser refused to keep something. */
  refused = false
  /** For a browser that refuses, so that one game still waits while another is played. */
  private readonly memory = new Map<string, string>()

  constructor(private readonly storage: Storage) {}

  private read(key: string): string | null {
    try {
      return this.storage.get(key)
    } catch {
      this.refused = true
      return this.memory.get(key) ?? null
    }
  }

  private write(key: string, value: string) {
    this.memory.set(key, value)
    try {
      this.storage.set(key, value)
    } catch {
      this.refused = true
    }
  }

  game(id: GameId): SavedGame | null {
    const key = keyOf(id, 'game')
    const text = this.read(key)
    if (!text) return null
    const game = replay(kindOf(id), parse(text))
    if (!game) this.write(key + '-broken', text)
    return game
  }

  keepGame(id: GameId, game: SavedGame | null) {
    const key = keyOf(id, 'game')
    if (!game) return this.write(key, '')
    const { session, mode, ...rest } = game
    const moves = session.played.map((p) => p.move)
    this.write(key, JSON.stringify({ rules: id, version: kindOf(id).version, [modeName(id)]: mode, ...rest, at: session.at, moves }))
  }

  record(id: GameId): GameRecord | null {
    const data = parse(this.read(keyOf(id, 'record')))
    if (!isObject(data) || !Array.isArray(data.wins) || !isCount(data.played) || !isCount(data.won)) return null
    const { played, won, wins, solvablePlayed, seen, lines, since } = data
    return {
      played, won, wins: wins.flatMap((win) => readWin(kindOf(id), win)),
      solvablePlayed: isCount(solvablePlayed) ? solvablePlayed : 0,
      lines: Array.isArray(lines) ? lines.flatMap((line) => readLine(kindOf(id), line)) : [],
      since: isCount(since) ? since : 0,
      seen: Array.isArray(seen) ? seen.filter(isCount) : [],
    }
  }

  /** Changes the record as it is now, which another window may have written. */
  changeRecord(id: GameId, known: GameRecord, change: (record: GameRecord) => GameRecord): GameRecord {
    const next = change(this.record(id) ?? known)
    this.write(keyOf(id, 'record'), JSON.stringify({ ...next, wins: next.wins.map((win) => writeWin(kindOf(id), win)) }))
    return next
  }

  /** All games of Vegas that have ended. */
  vegas(): VegasGame[] {
    const data = parse(this.read(VEGAS))
    return Array.isArray(data) ? data.flatMap(readVegas) : []
  }

  /** As it is now: another window may have added a game. */
  changeVegas(change: (games: readonly VegasGame[]) => readonly VegasGame[]): readonly VegasGame[] {
    const next = change(this.vegas())
    this.write(VEGAS, JSON.stringify(next.map(({ mode, ...rest }) => ({ ...rest, draw: mode }))))
    return next
  }

  private savedSettings(): Record<string, unknown> {
    const data = parse(this.read(SETTINGS))
    return isObject(data) ? data : {}
  }

  /** The game that was played last. */
  lastGame(): GameId {
    const { game } = this.savedSettings()
    return isGame(game) ? game : 'klondike'
  }

  settings(id: GameId): Settings {
    const all = this.savedSettings()
    const { language, music, volume, sounds, oneClick, speed, leftHanded, highContrast, counters } = all
    const own = id === 'klondike' ? all : isObject(all[id]) ? all[id] : {}
    const mode = own[modeName(id)]
    const kind = kindOf(id)
    return {
      mode: isMode(kind, mode) ? mode : kind.modes[0]!,
      level: isLevel(own.level) ? own.level : 'easy',
      solvable: kind.risky && own.solvable === true,
      vegas: id === 'klondike' && own.vegas === true,
      taught: own.taught === true,
      language: isLanguage(language) ? language : null,
      music: music !== false,
      volume: isShare(volume) ? volume : 0.6,
      // Who had switched the music off before there were sounds wants it quiet.
      sounds: isShare(sounds) ? sounds : music === false ? 0 : 0.6,
      oneClick: typeof oneClick === 'boolean' ? oneClick : null,
      speed: isSpeed(speed) ? speed : 'normal',
      leftHanded: leftHanded === true,
      highContrast: highContrast === true,
      counters: counters === true,
    }
  }

  /** Also remembers that this game was the last one. What is set for the others stays. */
  keepSettings(id: GameId, { mode, level, solvable, vegas, taught, ...shared }: Settings) {
    const own = { [modeName(id)]: mode, level, solvable, taught, ...(id === 'klondike' && { vegas }) }
    this.write(SETTINGS, JSON.stringify({ ...this.savedSettings(), ...shared, game: id, ...(id === 'klondike' ? own : { [id]: own }) }))
  }
}
