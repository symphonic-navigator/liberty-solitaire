import { Cursor, placesOf, step, type Direction, type Place } from '../../src/app/cursor'
import type { Game } from '../../src/app/game'
import type { Move } from '../../src/engine/table'

export type Press = Direction | 'press' | 'draw'
const DIRECTIONS: Direction[] = ['up', 'down', 'left', 'right']
export const nameOf = (p: Place) => `${p.pile} ${p.count}`

/** Plays one move with the fewest presses, and returns them. */
export function route(game: Game, cursor: Cursor, move: Move): Press[] {
  const presses: Press[] = []
  const press = (p: Press) => {
    presses.push(p)
    if (p === 'press') cursor.press()
    else if (p === 'draw') cursor.draw()
    else cursor.move(p)
  }
  if (move.from === 'stock' || move.to === 'stock') {
    press('draw')
    return presses
  }
  const { table } = game.state.session
  const places = placesOf(game.legalMoves())
  const queue = [{ place: cursor.state.at!, path: [] as Direction[] }]
  const seen = new Set<string>()
  for (const { place, path } of queue) {
    if (nameOf(place) === nameOf({ pile: move.from, count: move.count })) {
      path.forEach(press)
      press('press')
      if (!cursor.state.held) return presses // Done at once, where there was nothing to choose.
      for (let i = 0; cursor.state.held.to !== move.to && i < 12; i++) press('right')
      press('press')
      return presses
    }
    for (const direction of DIRECTIONS) {
      const next = step(game.kind.board, table, places, place, direction)
      if (!seen.has(nameOf(next))) {
        seen.add(nameOf(next))
        queue.push({ place: next, path: [...path, direction] })
      }
    }
  }
  throw new Error(`No way to ${nameOf({ pile: move.from, count: move.count })}`)
}
