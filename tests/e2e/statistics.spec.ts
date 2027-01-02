import { expect, test, type Page } from '@playwright/test'
import { MADE_UP } from '../support/made-up-lines'

const wins = [{ deal: 12, draw: 1, at: 12, level: 'easy', solvable: true }, { deal: 1, draw: 1, at: 1, level: 'easy' }]
async function open(page: Page, record: object = { played: 12, won: 7, solvablePlayed: 0, wins, seen: [], lines: MADE_UP }) {
  await page.addInitScript((record) => {
    if (!localStorage.getItem('liberty-solitaire/record')) localStorage.setItem('liberty-solitaire/record', record)
  }, JSON.stringify(record))
  await page.goto('/')
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByTestId('doors')).toHaveCount(0)
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Statistics' }).click()
}
const row = (page: Page, name: string) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) }).getByRole('cell').allInnerTexts()

for (const [where, width, height] of [['a desktop', 1280, 720], ['a phone', 390, 844]] as const) {
  test(`the statistics page shows what was counted by hand, on ${where}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page)
    expect(await row(page, 'Played')).toEqual(['8', '1', '0'])
    expect(await row(page, 'Won')).toEqual(['5', '0', '0'])
    expect(await row(page, 'Could not be won')).toEqual(['1', '1', '0'])
    expect(await row(page, 'Won of those that could be')).toEqual(['71%', '–', '–'])
    expect(await row(page, 'Best time')).toEqual(['3:12', '–', '–'])
    expect(await row(page, 'Fewest moves')).toEqual(['98', '–', '–'])
    expect(await row(page, 'Most wins in a row')).toEqual(['3', '0', '0'])
    await page.getByRole('button', { name: 'Draw 3' }).click()
    expect(await row(page, 'Best time')).toEqual(['–', '–', '7:05'])
    await page.getByRole('button', { name: 'All', exact: true }).click()
    expect(await row(page, 'Played')).toEqual(['11', '0', '0', '0', '0'])
    await expect(page.getByText('12 played, 7 won')).toBeVisible()
    await expect(page.getByText('Solvable deals only: Played: 1 · Won: 1 · worth 1,000 points')).toBeVisible()
    const fits = await page.getByRole('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth)
    expect(fits).toBe(true)
  })
}

test('counting anew asks first, and leaves the score alone', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Start counting anew' }).click()
  await page.getByRole('button', { name: 'Keep them' }).click()
  expect(await row(page, 'Played')).toEqual(['8', '1', '0'])
  await page.getByRole('button', { name: 'Start counting anew' }).click()
  await page.getByRole('button', { name: 'Start counting anew' }).click()
  expect(await row(page, 'Played')).toEqual(['0', '0', '0'])
  await expect(page.getByText('The first finished game will appear here.')).toBeVisible()
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '1000')
})

test('a game given up appears', async ({ page }) => {
  await open(page, { played: 0, won: 0, wins: [] })
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Space')
  await page.keyboard.press('n')
  await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Statistics' }).click()
  expect(await row(page, 'Played')).toEqual(['1', '0', '0'])
})
