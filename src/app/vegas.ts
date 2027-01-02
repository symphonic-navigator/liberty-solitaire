import { cashOf } from '../rules/klondike/vegas'

/** One game of Vegas that has ended. */
export interface VegasGame {
  readonly deal: number
  readonly mode: number
  /** How many cards came home. What it brought is worked out from that, never stored. */
  readonly home: number
  /** Milliseconds since 1970. */
  readonly at: number
}

export interface VegasRecord {
  /** When the player last went back to zero, or 0. */
  readonly since: number
  readonly games: readonly VegasGame[]
}
export const NO_VEGAS: VegasRecord = { since: 0, games: [] }

/** The deals are random, so the same cards twice are the same game, perhaps ended on two devices. */
export const isSameGame = (a: Pick<VegasGame, 'deal' | 'mode'>, b: Pick<VegasGame, 'deal' | 'mode'>) => a.deal === b.deal && a.mode === b.mode

/** Each game once. What came before the last "Back to zero" stays away. */
export function mergeVegas(mine: VegasRecord, theirs: VegasRecord): VegasRecord {
  const since = Math.max(mine.since, theirs.since)
  const first = new Map<string, VegasGame>()
  for (const game of [...mine.games, ...theirs.games].toSorted((a, b) => a.at - b.at || b.home - a.home)) {
    const key = `${game.mode}:${game.deal}`
    if (game.at >= since && !first.has(key)) first.set(key, game)
  }
  return { since, games: [...first.values()] }
}

export const sumOf = (games: readonly VegasGame[]) => games.reduce((sum, { home }) => sum + cashOf(home), 0)

/** For the statistics. Null where there is no game yet. */
export function vegasNumbers(games: readonly VegasGame[]) {
  if (!games.length) return null
  const homes = games.map(({ home }) => home)
  return {
    played: games.length,
    balance: sumOf(games),
    best: cashOf(Math.max(...homes)),
    average: homes.reduce((a, b) => a + b, 0) / games.length,
    allHome: homes.filter((home) => home === 52).length,
  }
}
