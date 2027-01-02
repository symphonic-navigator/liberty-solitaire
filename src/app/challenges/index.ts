import { GAME_IDS, type GameId } from '../games/kind'
import { indexOf, type Day } from './days'
import freecell from './freecell.json' with { type: 'json' }
import klondike from './klondike.json' with { type: 'json' }
import pyramid from './pyramid.json' with { type: 'json' }
import { readEntry, type Challenge, type Entry } from './list'
import spider from './spider.json' with { type: 'json' }
import tripeaks from './tripeaks.json' with { type: 'json' }

/** One for each day. A game that joins later brings its own, and every day since the first one gets them. */
export const LISTS: Partial<Record<GameId, readonly Entry[]>> = { klondike, freecell, spider, pyramid, tripeaks }
/** The games that have challenges, in the order of the menu. */
export const CHALLENGED = GAME_IDS.filter((id) => LISTS[id])

/** The challenge of a day. After the last one they begin again from the front. */
export function challengeOf(day: Day, game: GameId): Challenge | null {
  const list = LISTS[game]
  const index = indexOf(day)
  if (!list || index < 0) return null
  return readEntry(game, index % list.length, list[index % list.length]!)
}
