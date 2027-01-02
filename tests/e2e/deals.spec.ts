import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import type { Move } from '../../src/engine/table'
import won from '../support/won-game.json' with { type: 'json' }

const moves = won.moves as Move[]
const save = (at: number, more: object = {}) =>
  JSON.stringify({ rules: 'klondike', version: 1, deal: won.deal, draw: 1, level: 'easy', counted: at > 0, at, moves: moves.slice(0, at), ...more })

async function open(page: Page, { hash = '', game = '', settings = {} }: { hash?: string; game?: string; settings?: object } = {}) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(([game, settings]) => {
    if (localStorage.getItem('liberty-solitaire/settings')) return
    localStorage.setItem('liberty-solitaire/settings', settings!)
    if (game) localStorage.setItem('liberty-solitaire/game', game)
  }, [game, JSON.stringify({ music: false, sounds: 0, spider: { taught: true }, freecell: { taught: true }, ...settings })])
  await page.goto(`/${hash}`)
  return errors
}
async function enter(page: Page) {
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByTestId('doors')).toHaveCount(0)
}
const menu = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name, exact: true }).click()
}
const table = async (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('liberty-solitaire/game')!) as { deal: number; draw: number })
const waste = (page: Page) => page.locator('[data-pile=waste]')

test('a link shows the deal on the doors, deals it, and is gone after that', async ({ page }) => {
  const errors = await open(page, { hash: '#S2-20417' })
  await expect(page.getByTestId('doors')).toContainText('Waiting for you: Spider, Two houses, deal S2-20417')
  await enter(page)
  await expect(page.getByTestId('about')).toContainText('no points · chosen by number')
  // Measured beside the game.
  await expect(page.getByTestId('about')).toHaveText(/^Spider · (Easy|Medium|Hard) · no points · chosen by number$/, { timeout: 20_000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(new URL(page.url()).hash).toBe('')
  await menu(page, 'Deal number')
  await expect(page.getByText('On the table: S2-20417')).toBeVisible()
  expect(errors).toEqual([])
})

test('a link asks first if a game is running, and "keep playing" changes nothing', async ({ page }) => {
  await open(page, { hash: '#K3-20417', game: save(5) })
  await enter(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Keep playing' }).click()
  expect(await table(page)).toMatchObject({ deal: won.deal, draw: 1, at: 5 })
  await page.evaluate(() => { location.hash = '#K3-20417' })
  await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click()
  // The truth about the old one, and then the deal that was asked for.
  await expect(page.getByRole('dialog')).toContainText('could have been won')
  await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click()
  await expect.poll(() => table(page)).toMatchObject({ deal: 20417, draw: 3, chosen: true })
  await page.keyboard.press('Space')
  await expect(waste(page)).toHaveCount(3)
})

test('nonsense after the # starts the game as always', async ({ page }) => {
  const errors = await open(page, { hash: '#K9-<script>' })
  await enter(page)
  await expect(page.getByTestId('about')).toContainText('1,000')
  expect(errors).toEqual([])
})

test('a deal by its number, with nothing but the keyboard', async ({ page }) => {
  await open(page)
  await enter(page)
  await menu(page, 'Deal number')
  const field = page.getByLabel('A number or a code')
  await field.focus()
  await page.keyboard.type('xyz')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('There is no such deal')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('k3-2047')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type('1')
  await expect(field).toHaveValue('k3-20417')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(() => table(page)).toMatchObject({ deal: 20417, draw: 3 })
  await menu(page, 'Deal number')
  await field.fill('5')
  await page.getByRole('button', { name: 'Play this deal' }).click()
  // Number alone: as it is set for the next deal.
  await expect.poll(() => table(page)).toMatchObject({ deal: 5, draw: 1 })
})

test('sharing copies the deal with its link, and after a win the result', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page, { game: save(moves.length, { time: 200_000 }), settings: { speed: 'none' } })
  await enter(page)
  const link = `https://symphonic-navigator.github.io/liberty-solitaire/#K1-${won.deal}`
  await menu(page, 'Deal number')
  await page.getByRole('button', { name: 'Copy for a friend' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  const copied = () => page.evaluate(() => navigator.clipboard.readText())
  expect(await copied()).toBe(`Liberty Solitaire, Klondike, Draw 1, deal K1-${won.deal}.\n${link}`)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('f')
  await page.keyboard.press('f')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Copy for a friend' }).click()
  await expect.poll(copied).toMatch(/Won in 3:2\d with \d+ moves\.\nhttps/)
})

test('where copying is forbidden, the text is shown', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
    document.execCommand = () => false
  })
  await open(page)
  await enter(page)
  await menu(page, 'Deal number')
  await page.getByRole('button', { name: 'Copy for a friend' }).click()
  await expect(page.getByLabel('Please copy this text yourself')).toHaveValue(/liberty-solitaire\/#K1-\d+$/)
})

test('progress goes into a file and comes back after the browser was cleared', async ({ page }) => {
  const record = { played: 3, won: 1, wins: [{ deal: 5, draw: 1, at: 7, level: 'hard' }], seen: [5, won.deal], lines: [{ deal: 5, mode: 1, level: 'hard', at: 7, won: true, winnable: 'yes', time: 1000, moves: 90 }] }
  await page.addInitScript((record) => {
    if (!sessionStorage.getItem('cleared')) localStorage.setItem('liberty-solitaire/record', record)
  }, JSON.stringify(record))
  await open(page, { game: save(6) })
  await enter(page)
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '2500')
  await menu(page, 'Keep my progress')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as a file' }).click()])
  expect(download.suggestedFilename()).toMatch(/^liberty-solitaire-\d{4}-\d\d-\d\d\.json$/)
  const text = await readFile(await download.path(), 'utf8')

  await page.evaluate(() => { sessionStorage.setItem('cleared', '1'); localStorage.clear(); localStorage.setItem('liberty-solitaire/settings', '{"music":false,"sounds":0}') })
  await page.goto('/')
  await enter(page)
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '0')
  await menu(page, 'Keep my progress')
  const file = (buffer: string) => page.locator('input[type=file]').setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(buffer) })
  await file(text.slice(0, 200))
  await expect(page.getByText('This can’t be read')).toBeVisible()
  await file(text)
  await expect(page.getByText('4 games, 2,500 points, saved on')).toBeVisible()
  await page.getByRole('button', { name: 'Add to mine' }).click()
  await expect(page.getByText('Added to your progress.')).toBeVisible()
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '2500')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  expect(await table(page)).toMatchObject({ deal: won.deal, at: 6 })
})
