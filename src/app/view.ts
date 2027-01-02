import { useSyncExternalStore } from 'react'

/** How the game is laid out: as on a desk, or on a phone held upright or on its side. */
export type View = 'table' | 'upright' | 'sideways'

/** A window whose shorter side is below this is a phone's. The stylesheet has the same limit. */
const PHONE = 500

export const viewOf = (width: number, height: number): View =>
  Math.min(width, height) >= PHONE ? 'table' : height >= width ? 'upright' : 'sideways'

const subscribe = (changed: () => void) => {
  addEventListener('resize', changed)
  return () => removeEventListener('resize', changed)
}
export const useView = (): View => useSyncExternalStore(subscribe, () => viewOf(innerWidth, innerHeight))
