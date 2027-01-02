// What follows the "#" in the address. Everything that a link can ask for is read here.
import { readCode, type DealCode } from './codes'

/** What a link asks for. Null starts the game as always. */
export function readAddress(hash = location.hash): DealCode | null {
  return hash.startsWith('#') ? readCode(hash) : null
}

/** So that a reload doesn't ask for it again. */
export function clearAddress() {
  try {
    history.replaceState(history.state, '', location.pathname + location.search)
  } catch {
    // A page around the game may forbid it.
  }
}
