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
