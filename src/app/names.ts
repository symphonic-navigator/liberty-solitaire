import type { Level } from './deals/list'
import type { Kind } from './games/kind'
import { say, type Texts } from './languages'

/** What a player can choose apart from the level. Empty if there is nothing to choose. */
export const modeName = (t: Texts, { id, modes }: Kind, mode: number) =>
  modes.length < 2 ? '' : id === 'klondike' ? (mode === 1 ? t.drawOne : t.drawThree) : mode === 1 ? t.oneHouse : t.twoHouses

export function oddsText(t: Texts, kind: Kind, mode: number, level: Level, solvable: boolean): string {
  const odds = solvable ? null : kind.oddsOf(mode, level)
  return odds ? say(t.odds, { n: odds }) : t.allSolvable
}

/** As on a clock: 4:12, or 1:04:12. */
export function timeText(milliseconds: number): string {
  const all = Math.floor(milliseconds / 1000)
  const two = (n: number) => String(n).padStart(2, '0')
  const [hours, minutes, seconds] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, all % 60]
  return hours ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`
}
