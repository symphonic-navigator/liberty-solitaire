import { expect, test, type Page } from '@playwright/test'
import type { Move } from '../../src/engine/table'
import won from '../support/won-game.json' with { type: 'json' }

const moves = won.moves as Move[]

/** Counts every sound that the page really starts, and watches how loud it gets. */
async function open(page: Page, settings: object = {}) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(({ game, settings }) => {
    localStorage.setItem('liberty-solitaire/game', game)
    if (!localStorage.getItem('liberty-solitaire/settings')) localStorage.setItem('liberty-solitaire/settings', settings)
    const w = window as unknown as { started: number; context?: AudioContext }
    w.started = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      w.started++
      w.context = this.context as AudioContext
      return start.apply(this, args)
    }
  }, { game: JSON.stringify({ rules: 'klondike', version: 1, deal: won.deal, draw: 1, level: 'easy', counted: true, at: moves.length, moves }), settings: JSON.stringify(settings) })
  await page.goto('/')
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByTestId('doors')).toHaveCount(0)
  return errors
}
const started = (page: Page) => page.evaluate(() => (window as unknown as { started: number }).started)

test('doors, auto-resolve and launch can be heard, with the music off as well', async ({ page }) => {
  const errors = await open(page, { music: false, sounds: 0.6 })
  expect(await started(page)).toBe(2)
  await page.keyboard.press('f')
  await expect(page.getByTestId('launch')).toBeVisible({ timeout: 20_000 })
  const towers = await started(page)
  expect(towers).toBeGreaterThan(10)
  await expect(page.getByRole('alertdialog')).toBeVisible({ timeout: 15_000 })
  expect(await started(page)).toBe(towers + 4)
  expect(errors).toEqual([])
})

test('at volume 0 nothing is played, and the menu switches the sounds on', async ({ page }) => {
  await open(page, { sounds: 0 })
  await page.keyboard.press('Control+z')
  await page.keyboard.press('h')
  expect(await started(page)).toBe(0)
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Sound and language' }).click()
  await page.getByLabel('Sounds: Volume').fill('50')
  await expect.poll(() => started(page)).toBeGreaterThan(0)
  await page.reload()
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect.poll(() => started(page)).toBe(2)
})

test('another window silences this one', async ({ page, context }) => {
  await open(page)
  const other = await context.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByText('This game is being played in another window.')).toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as unknown as { context: AudioContext }).context.state)).toBe('suspended')
})

test('the sounds are made beside the game, not by it', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { made: number }
    w.made = 0
    const Real = Worker
    window.Worker = class extends Real {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args)
        this.addEventListener('message', () => w.made++)
      }
    }
  })
  await open(page)
  await expect.poll(() => page.evaluate(() => (window as unknown as { made: number }).made)).toBe(90)
})
