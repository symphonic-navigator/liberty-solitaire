// How cards travel. Straight lines, a quick start, a long glide, an exact stop.
import type { Place } from './layout'

const GLIDE = 'cubic-bezier(0.1, 0.8, 0.2, 1)'
const TRAVEL = 190
const TURN = 190
const ABOVE = 1000

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const at = ({ x, y }: { x: number; y: number }) => `translate(${x}px, ${y}px)`

/** Puts everything that still moves at its goal, because something new begins. */
export function settle(table: HTMLElement) {
  for (const animation of table.getAnimations({ subtree: true })) animation.finish()
}

export function travel(card: HTMLElement, from: Place, to: Place, delay = 0, duration = TRAVEL) {
  if (calm() || (from.x === to.x && from.y === to.y)) return
  const zIndex = ABOVE + to.z
  card.animate(
    [{ transform: at(from), zIndex }, { transform: at(to), zIndex }],
    { duration, delay, easing: GLIDE, fill: 'backwards' },
  )
}

/** Like a revolving door: one side narrows, the other opens, and the light runs across. */
export function turn(card: HTMLElement, faceUp: boolean, delay = 0) {
  if (calm()) return
  const [front, back, light] = ['front', 'back', 'light'].map((side) => card.querySelector<HTMLElement>(`[data-side=${side}]`)!)
  const [hides, shows] = faceUp ? [back!, front!] : [front!, back!]
  const half = TURN / 2
  const closed = { transform: 'scaleX(0)', visibility: 'visible' }
  const open = { transform: 'scaleX(1)', visibility: 'visible' }
  hides.animate([open, closed], { duration: half, delay, easing: 'ease-in', fill: 'backwards' })
  shows.animate([closed, closed], { duration: delay + half })
  shows.animate([closed, open], { duration: half, delay: delay + half, easing: 'ease-out' })
  light!.animate([{ opacity: 0 }, { opacity: 0.7 }, { opacity: 0 }], { duration: TURN, delay })
}

/** The windows of the tower light up from the middle outwards. */
export function lightUp(card: HTMLElement, delay = TRAVEL) {
  if (calm()) return
  card.querySelector('.glow')?.animate([{ clipPath: 'inset(0 50%)' }, { clipPath: 'inset(0 0)' }], {
    duration: 420, delay, easing: GLIDE, fill: 'backwards',
  })
}

const DEAL_STEP = 32
/** When card number `i` leaves the stock. 28 cards are down in under 1.5 seconds. */
export const dealDelay = (i: number) => i * DEAL_STEP
export const DEAL_TRAVEL = 420
