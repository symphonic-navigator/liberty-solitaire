import { expect, test, type Page } from '@playwright/test'
import { Cursor } from '../../src/app/cursor'
import { Game } from '../../src/app/game'
import { begin } from '../../src/engine/session'
import type { Move } from '../../src/engine/table'
import { klondike } from '../../src/rules/klondike/rules'
import { route, type Press } from '../support/route'
import won from '../support/won-game.json' with { type: 'json' }

const BUTTONS = { press: 0, back: 1, draw: 2, hint: 3, undo: 4, redo: 5, view: 8, menu: 9, up: 12, down: 13, left: 14, right: 15 }
const KEYS: Record<Press, string> = { press: 'Enter', draw: 'Space', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
const SAVE = JSON.stringify({ rules: 'klondike', version: 1, deal: won.deal, draw: 1, level: 'easy', counted: false, at: 0, moves: [] })

/** Every press that wins the recorded game, from the first one, which only shows the cursor. */
function allPresses(): Press[] {
  const game = new Game({ storage: { get: () => null, set: () => {} }, nextDeal: ({ level }) => ({ deal: won.deal, level, again: false }), now: () => 0 })
  game.state = { ...game.state, session: begin(klondike.deal(won.deal, { draw: 1 })) }
  const cursor = new Cursor(game)
  cursor.press()
  return ['press', ...(won.moves as Move[]).flatMap((move) => route(game, cursor, move))]
}

/** A controller that exists only for the page, behind a ghost at index 0. */
async function plugIn(page: Page, id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)') {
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
const tap = (page: Page, button: number) =>
  page.evaluate(async (button) => {
    const { pad } = window as unknown as { pad: { buttons: object[] } }
    const frames = () => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))
    pad.buttons[button] = { pressed: true, value: 1 }
    await frames()
    pad.buttons[button] = { pressed: false, value: 0 }
    await frames()
  }, button)

async function open(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((save) => {
    if (localStorage.getItem('liberty-solitaire/game') === null) localStorage.setItem('liberty-solitaire/game', save)
  }, SAVE)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Step in' })).toBeVisible()
  return errors
}
const doorsOpen = (page: Page) => expect(page.getByTestId('doors')).toHaveCount(0)
const cursor = (page: Page) => page.getByTestId('cursor')

test('a full game, from the lift doors to the next deal, with nothing but the keyboard', async ({ page }) => {
  const errors = await open(page)
  await page.keyboard.press('Enter')
  await doorsOpen(page)
  for (const press of allPresses()) await page.keyboard.press(KEYS[press])
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible()
  await page.keyboard.press('f')
  await page.keyboard.press('f')
  await expect(page.getByTestId('launch')).toBeVisible()
  await page.waitForTimeout(600)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alertdialog')).toContainText('+1,000')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('launch')).toHaveCount(0)
  await expect(page.locator('[data-pile=stock][data-card]')).toHaveCount(24)
  expect(errors).toEqual([])
})

test('a full game, from the lift doors to the next deal, with nothing but a controller', async ({ page }) => {
  await plugIn(page)
  const errors = await open(page)
  await expect(page.getByRole('button', { name: 'Step in' })).toContainText('A')
  await tap(page, BUTTONS.press)
  await doorsOpen(page)
  for (const press of allPresses()) await tap(page, BUTTONS[press])
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible()
  await tap(page, BUTTONS.view)
  await expect(page.locator('[data-pile=sun][data-card]')).not.toHaveCount(13)
  await page.evaluate(() => Object.assign((window as never as { pad: { buttons: object[] } }).pad.buttons, { 8: { pressed: true, value: 1 } }))
  await page.waitForTimeout(700)
  await page.evaluate(() => Object.assign((window as never as { pad: { buttons: object[] } }).pad.buttons, { 8: { pressed: false, value: 0 } }))
  await page.waitForTimeout(100)
  await tap(page, BUTTONS.view)
  await expect(page.getByTestId('launch')).toBeVisible()
  await page.waitForTimeout(600)
  await tap(page, BUTTONS.press)
  await expect(page.getByRole('alertdialog')).toContainText('+1,000')
  await tap(page, BUTTONS.press)
  await expect(page.getByTestId('launch')).toHaveCount(0)
  await expect(page.locator('[data-pile=stock][data-card]')).toHaveCount(24)
  expect(errors).toEqual([])
})

test('the menu by controller: level, language, volume, and back', async ({ page }) => {
  await plugIn(page)
  await open(page)
  await tap(page, BUTTONS.press)
  await doorsOpen(page)
  await tap(page, BUTTONS.menu)
  const menu = page.getByRole('dialog')
  await expect(menu).toBeVisible()
  const go = async (name: string | RegExp, button: number) => {
    const wanted = menu.getByRole('button', { name })
    for (let i = 0; i < 12 && !(await wanted.evaluate((e) => e === document.activeElement)); i++) await tap(page, button)
    await expect(wanted).toBeFocused()
  }
  await go(/^Easy/, BUTTONS.down)
  await go(/^Hard/, BUTTONS.right)
  await tap(page, BUTTONS.press)
  await expect(page.getByTestId('odds')).toHaveText('1 in 5 can’t be won')
  await go('Deal number', BUTTONS.down)
  await go('Sound and language', BUTTONS.right)
  await tap(page, BUTTONS.press)
  await go('English', BUTTONS.down)
  await go('Deutsch', BUTTONS.right)
  await tap(page, BUTTONS.press)
  await expect(page.getByRole('dialog', { name: 'Klang und Sprache' })).toBeVisible()
  const volume = page.getByRole('slider', { name: 'Musik' })
  for (let i = 0; i < 6 && !(await volume.evaluate((e) => e === document.activeElement)); i++) await tap(page, BUTTONS.up)
  await expect(volume).toHaveValue('60')
  await tap(page, BUTTONS.left)
  await expect(volume).toHaveValue('55')
  await tap(page, BUTTONS.back)
  await expect(page.getByRole('dialog', { name: 'Menü' })).toBeVisible()
  await tap(page, BUTTONS.back)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await tap(page, BUTTONS.draw)
  await expect(page.locator('[data-pile=waste][data-card]')).toHaveCount(1)
  await tap(page, BUTTONS.undo)
  await expect(page.locator('[data-pile=waste][data-card]')).toHaveCount(0)
})

test('Escape puts a card back first and opens the menu only then', async ({ page }) => {
  await open(page)
  await page.keyboard.press('Enter')
  await doorsOpen(page)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(cursor(page)).toHaveAttribute('data-to', /./)
  await expect(page.getByTestId('legend')).toContainText('Put down')
  await page.keyboard.press('Escape')
  await expect(cursor(page)).not.toHaveAttribute('data-to', /./)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await expect(cursor(page)).toBeVisible()
})

test('symbols follow the hand: PlayStation, keys, mouse', async ({ page }) => {
  await plugIn(page, '054c-0ce6-DualSense Wireless Controller')
  await open(page)
  await tap(page, BUTTONS.press)
  await doorsOpen(page)
  await tap(page, BUTTONS.down)
  const undo = page.getByRole('button', { name: 'Undo' })
  await expect(undo).toContainText('L1')
  await page.keyboard.press('ArrowLeft')
  await expect(undo).toContainText('Ctrl Z')
  await page.mouse.move(300, 300)
  await page.mouse.move(400, 340)
  await expect(undo).toHaveText('Undo')
  await expect(cursor(page)).toHaveCount(0)
})

test('of two windows only one plays, and the game moves with the player', async ({ page, context }) => {
  await open(page)
  await page.getByRole('button', { name: 'Step in' }).click()
  await doorsOpen(page)
  await page.keyboard.press('Space')
  await page.keyboard.press('Space')
  const other = await context.newPage()
  await plugIn(other)
  await other.goto('/')
  const stepIn = other.getByRole('button', { name: 'Step in' })
  await expect(stepIn).toBeVisible()
  // A controller reaches every window, so it can't take the game away from one that plays.
  await tap(other, BUTTONS.press)
  await expect(stepIn).toBeVisible()
  await expect(page.getByTestId('doors')).toHaveCount(0)
  await stepIn.click()
  await doorsOpen(other)
  await expect(other.locator('[data-pile=waste][data-card]')).toHaveCount(2)
  await expect(page.getByText('being played in another window')).toBeVisible()
  await other.keyboard.press('Space')
  await expect(other.locator('[data-pile=waste][data-card]')).toHaveCount(3)
  await page.getByRole('button', { name: 'Step in' }).click()
  await doorsOpen(page)
  await expect(page.locator('[data-pile=waste][data-card]')).toHaveCount(3)
  await expect(other.getByText('being played in another window')).toBeVisible()
})
