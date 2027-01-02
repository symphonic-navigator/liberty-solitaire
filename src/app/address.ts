// What follows the "#" in the address. Everything that a link can ask for is read here.
import { isDay, type Day } from './challenges/days'
import { readCode, type DealCode } from './codes'

/** What a link asks for: a deal, or a day in the calendar. Null starts the game as always. */
export function readAddress(hash = location.hash): DealCode | Day | null {
  if (!hash.startsWith('#')) return null
  const day = hash.slice(1)
  return isDay(day) ? day : readCode(hash)
}

/** So that a reload doesn't ask for it again. */
export function clearAddress() {
  try {
    history.replaceState(history.state, '', location.pathname + location.search)
  } catch {
    // A page around the game may forbid it.
  }
}
