import type { Direction } from './cursor'

const middle = (e: Element) => {
  const { left, right, top, bottom } = e.getBoundingClientRect()
  return { x: (left + right) / 2, y: (top + bottom) / 2, top, bottom }
}

/** What can be reached in a dialog without a mouse. Links only by key: no browser lets a controller open a page reliably. */
const reachable = (box: Element, links: boolean) =>
  [...box.querySelectorAll<HTMLElement>(`button:enabled, input:not([type=file]), textarea${links ? ', a[href]' : ''}`)]

export const isSlider = (e: Element | null): e is HTMLInputElement => e instanceof HTMLInputElement && e.type === 'range'

/** Somebody writes here, so the keys belong to the text. */
export const isWriting = (e: Element | null) => e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && e.type === 'text')

/** Moves from button to button, and sliders by their value. */
export function moveFocus(box: Element, direction: Direction, links: boolean) {
  const all = reachable(box, links)
  const now = document.activeElement as HTMLElement | null
  if (!now || !all.includes(now)) return all[0]?.focus()
  const across = direction === 'left' || direction === 'right'
  if (across && isSlider(now)) {
    if (direction === 'left') now.stepDown(5)
    else now.stepUp(5)
    now.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }
  const here = middle(now)
  const sign = direction === 'down' || direction === 'right' ? 1 : -1
  const sameRow = (m: typeof here) => m.top < here.y && m.bottom > here.y
  // Where two lanes lie side by side, up and down stay in theirs, and left and right lead across, to what is level or nearest to it.
  const lane = now.closest('[data-lane]')
  const inLane = (e: Element) => e.closest('[data-lane]') === lane
  const others = all.filter((e) => e !== now).map((e) => ({ e, m: middle(e) }))
  const ahead = others.filter(({ m }) => (across ? sameRow(m) && sign * (m.x - here.x) > 0 : !sameRow(m) && sign * (m.y - here.y) > 0))
  const beside = across && lane ? others.filter(({ e, m }) => !inLane(e) && e.closest('[data-lane]') && sign * (m.x - here.x) > 0) : []
  const near = ahead.filter(({ e }) => inLane(e))
  const next = (near.length ? near : beside.length ? beside : ahead)
    // Up and down: the nearest row counts first, then the nearest button in it.
    .sort((a, b) => (across && !beside.length ? 0 : Math.round(Math.abs(a.m.y - here.y) - Math.abs(b.m.y - here.y))) || Math.abs(a.m.x - here.x) - Math.abs(b.m.x - here.x))[0]
  next?.e.focus()
}

export function pressFocused(box: Element, links: boolean) {
  const now = document.activeElement as HTMLElement | null
  if (now && reachable(box, links).includes(now)) {
    if (!isSlider(now)) now.click()
  } else reachable(box, links)[0]?.focus()
}
