// A deal as people pass it on: K3-20417 is Klondike, draw 3, deal 20417.
import { KINDS, kindOf } from './games'
import type { GameId } from './games/kind'

export interface DealCode {
  readonly game: GameId
  readonly mode: number
  readonly deal: number
  /** Klondike by Vegas rules. */
  readonly vegas?: boolean
}
/** Klondike's codes by Vegas rules, for each mode. */
const VEGAS: Readonly<Record<number, string>> = { 1: 'V1', 3: 'V3' }

/** As many as there are different shuffles. */
export const LAST_DEAL = 2 ** 32 - 1
/** Always this address, because nobody can count on an artifact to see what follows the "#". */
export const HOME = 'https://symphonic-navigator.github.io/liberty-solitaire/'

export const prefixOf = ({ game, mode, vegas }: Omit<DealCode, 'deal'>) => (vegas ? VEGAS : kindOf(game).codes)[mode]!
export const codeOf = ({ game, mode, deal, vegas }: DealCode) => `${prefixOf({ game, mode, vegas })}-${deal}`
export const linkOf = (code: DealCode) => `${HOME}#${codeOf(code)}`
export const isSame = (a: DealCode, b: DealCode) => a.game === b.game && a.mode === b.mode && a.deal === b.deal && !a.vegas === !b.vegas

/** Reads a code, or a link with one in it. `here`: what a bare number means. Null if it is none. */
export function readCode(text: string, here?: Omit<DealCode, 'deal'>): DealCode | null {
  const code = text.slice(text.lastIndexOf('#') + 1).replace(/\s/g, '').toUpperCase()
  const [, letters, digits] = /^(?:([A-Z]+\d*)[-‐‑–—])?(\d{1,12})$/.exec(code) ?? []
  const deal = Number(digits)
  if (!digits || deal < 1 || deal > LAST_DEAL) return null
  if (!letters) return here ? { game: here.game, mode: here.mode, deal, ...(here.vegas && { vegas: true }) } : null
  for (const { id, codes } of KINDS)
    for (const [mode, name] of Object.entries(codes)) if (name === letters) return { game: id, mode: Number(mode), deal }
  for (const [mode, name] of Object.entries(VEGAS)) if (name === letters) return { game: 'klondike', mode: Number(mode), deal, vegas: true }
  return null
}
