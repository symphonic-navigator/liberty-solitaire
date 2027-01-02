// Score, statistics and running games as one text, to keep it or to take it to another device.
import { KINDS, isGame } from './games'
import type { GameId, Kind } from './games/kind'
import { scoreOf, type GameRecord, type Line, type Win } from './record'
import { isObject, marksIn, packGame, packRecord, packVegas, unpackGame, unpackRecord, unpackVegas, type Marks, type SavedGame } from './saves'
import { NO_VEGAS, type VegasRecord } from './vegas'

const FORMAT = 'liberty-solitaire'
const VERSION = 1

export interface Progress {
  /** Milliseconds since 1970. */
  readonly savedAt: number
  readonly records: Partial<Readonly<Record<GameId, GameRecord>>>
  /** Games that were not finished. */
  readonly games: Partial<Readonly<Record<GameId, SavedGame>>>
  readonly vegas: VegasRecord
  /** The daily challenges done. */
  readonly marks: Marks
}

/** Other parts may add fields of their own beside these: whoever doesn't know a field leaves it alone. */
export function writeProgress({ savedAt, records, games, vegas, marks }: Progress): string {
  const each = <T>(values: Partial<Record<GameId, T>>, pack: (kind: Kind, value: T) => object) =>
    Object.fromEntries(KINDS.flatMap((kind) => (values[kind.id] ? [[kind.id, pack(kind, values[kind.id]!)]] : [])))
  return JSON.stringify({ format: FORMAT, version: VERSION, savedAt, records: each(records, packRecord), games: each(games, packGame), vegas: packVegas(vegas), marks })
}

/** All or nothing: a file that is damaged anywhere is refused as a whole. */
export function readProgress(text: string): Progress | 'bad' | 'newer' {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return 'bad'
  }
  if (!isObject(data) || data.format !== FORMAT || typeof data.version !== 'number') return 'bad'
  if (data.version > VERSION) return 'newer'
  const { savedAt, records, games } = data
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt) || !isObject(records) || !isObject(games)) return 'bad'
  // A game that this version doesn't have yet.
  if (![...Object.keys(records), ...Object.keys(games)].every(isGame)) return 'newer'

  const read: { records: Partial<Record<GameId, GameRecord>>; games: Partial<Record<GameId, SavedGame>> } = { records: {}, games: {} }
  for (const kind of KINDS) {
    const record = records[kind.id]
    if (record !== undefined) {
      const known = unpackRecord(kind, record)
      const isWhole = (name: 'wins' | 'lines' | 'seen') => isObject(record) && Array.isArray(record[name]) && record[name].length === known![name].length
      if (!known || !isWhole('wins') || !isWhole('lines') || !isWhole('seen')) return 'bad'
      read.records[kind.id] = known
    }
    const game = games[kind.id]
    if (game === undefined) continue
    // The rules may have changed since. Then the game can't go on, but all else is still good.
    if (isObject(game) && game.rules === kind.id && game.version !== kind.version) continue
    const known = unpackGame(kind, game)
    if (!known) return 'bad'
    read.games[kind.id] = known
  }
  // Files from before there was Vegas have nothing about it, and the same goes for challenges.
  const vegas = data.vegas === undefined ? NO_VEGAS : unpackVegas(data.vegas)
  if (!vegas || (isObject(data.vegas) && Array.isArray(data.vegas.games) && data.vegas.games.length !== vegas.games.length)) return 'bad'
  return { savedAt, ...read, vegas, marks: marksIn(data.marks) }
}

const keyOf = ({ mode, deal, at }: Win | Line) => `${mode}:${deal}:${at}`
/** Each thing once. Of two that are the same, the one that knows more. */
function union<T extends Win | Line>(all: readonly T[], knows: (one: T) => boolean): T[] {
  const found = new Map<string, T>()
  for (const one of all) {
    const key = keyOf(one)
    if (!found.has(key) || (!knows(found.get(key)!) && knows(one))) found.set(key, one)
  }
  return [...found.values()].toSorted((a, b) => a.at - b.at)
}

/** Adds and never takes away. Adding the same twice changes nothing. */
export function mergeRecords(mine: GameRecord, theirs: GameRecord): GameRecord {
  const since = Math.max(mine.since, theirs.since)
  // Totals from before there were lines can't be told apart, so the larger ones count. After a new beginning only those since then.
  const totals = [mine, theirs].filter((record) => record.since === since)
  const larger = totals.reduce((a, b) => (b.played > a.played || (b.played === a.played && b.won > a.won) ? b : a))
  return {
    played: larger.played,
    won: larger.won,
    solvablePlayed: Math.max(...totals.map((record) => record.solvablePlayed)),
    since,
    lines: union([...mine.lines, ...theirs.lines], (line) => line.winnable !== 'unknown').filter((line) => line.at >= since),
    wins: union([...mine.wins, ...theirs.wins], (win) => !!win.level),
    seen: [...new Set([...mine.seen, ...theirs.seen])],
  }
}

/** What to tell the player about it before it is added. */
export function summaryOf({ records, vegas }: Progress): { readonly games: number; readonly score: number } {
  let games = vegas.games.length
  let score = 0
  for (const kind of KINDS) {
    const record = records[kind.id]
    if (!record) continue
    games += record.played + record.solvablePlayed + record.lines.length
    score += scoreOf(kind, record.wins)
  }
  return { games, score }
}
