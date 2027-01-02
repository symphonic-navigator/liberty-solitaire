import { codeOf, linkOf, type DealCode } from './codes'
import type { Level } from './deals/list'
import type { GameState } from './game'
import { kindOf } from './games'
import type { Kind } from './games/kind'
import { say, type Texts } from './languages'

/** What a player can choose apart from the level. Empty if there is nothing to choose. */
export const modeName = (t: Texts, { id, modes }: Kind, mode: number) =>
  modes.length < 2 ? '' : id === 'klondike' ? (mode === 1 ? t.drawOne : t.drawThree) : mode === 1 ? t.oneHouse : t.twoHouses

export function oddsText(t: Texts, kind: Kind, mode: number, level: Level, solvable: boolean): string {
  const odds = solvable ? null : kind.oddsOf(mode, level)
  return odds ? say(t.odds, { n: odds }) : t.allSolvable
}

/** A game with its mode, where it has more than one: "Klondike, Draw 3" or "Klondike, Vegas, Draw 3". */
export function gameName(t: Texts, { game, mode, vegas }: Omit<DealCode, 'deal'>): string {
  const kind = kindOf(game)
  return [kind.name, vegas && t.vegas.name, modeName(t, kind, mode)].filter(Boolean).join(', ')
}

/** What a friend gets: the deal, after a win also how it went, and the link. */
export function shareText(t: Texts, state: Pick<GameState, 'game' | 'mode' | 'deal' | 'vegas' | 'phase' | 'session'>, time: number | null = null): string {
  const result = state.phase === 'won' && time !== null ? ` ${say(t.sharedWin, { time: timeText(time), n: state.session.at })}` : ''
  return `${say(t.shared, { game: gameName(t, state), code: codeOf(state) })}${result}\n${linkOf(state)}`
}

/** As on a clock: 4:12, or 1:04:12. */
export function timeText(milliseconds: number): string {
  const all = Math.floor(milliseconds / 1000)
  const two = (n: number) => String(n).padStart(2, '0')
  const [hours, minutes, seconds] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, all % 60]
  return hours ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`
}
