import type { Kind } from './games/kind'
import type { Texts } from './languages'

/** What a player can choose apart from the level. */
export const modeName = (t: Texts, { id }: Kind, mode: number) =>
  id === 'klondike' ? (mode === 1 ? t.drawOne : t.drawThree) : mode === 1 ? t.oneHouse : t.twoHouses
