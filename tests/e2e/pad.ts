import type { Page } from '@playwright/test'

/** A controller that exists only for the page, behind a ghost at index 0. */
export async function plugIn(page: Page, id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)') {
  await page.addInitScript((id) => {
    const pad = (index: number, id: string, mapping: string) => ({
      index, id, mapping, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    })
    const ghost = pad(0, 'Keychron Link', '')
    ghost.buttons[0] = { pressed: true, value: 1 }
    ghost.axes = [-1, -1, 0, 0]
    const real = pad(2, id, 'standard')
    Object.assign(window, { pad: real })
    navigator.getGamepads = () => [ghost, null, real] as unknown as Gamepad[]
  }, id)
}
/** Presses a button for two frames and lets go for two. */
export const tap = (page: Page, button: number) =>
  page.evaluate(async (button) => {
    const { pad } = window as unknown as { pad: { buttons: object[] } }
    const frames = () => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))
    pad.buttons[button] = { pressed: true, value: 1 }
    await frames()
    pad.buttons[button] = { pressed: false, value: 0 }
    await frames()
  }, button)
