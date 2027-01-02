import { expect, test, type Locator, type Page } from '@playwright/test'
import { challengeOf, LISTS } from '../../src/app/challenges'
import { progressOf } from '../../src/app/challenges/goals'
import { GOAL_KINDS } from '../../src/app/challenges/list'
import { kindOf } from '../../src/app/games'
import { applySteps, type Move } from '../../src/engine/table'
import { plugIn, tap } from './pad'

const klondike = kindOf('klondike')
const dayAt = (index: number) => new Date(Date.UTC(2027, 0, 1 + index, 12)).toISOString().slice(0, 10)
const dayWith = (goal: string) => dayAt(LISTS.klondike!.findIndex((e) => GOAL_KINDS[e[3]!] === goal))

/** A win of the solver for the challenge of a day, up to the move that the goal still needs. */
function almost(day: string): { moves: Move[]; last: Move } {
  const { deal, mode, goal } = challengeOf(day, 'klondike')!
  const search = klondike.searchWin(klondike.deal(deal, mode), mode, 200_000)
  let step = search.next()
  while (!step.done) step = search.next()
  if (step.value.answer !== 'yes') throw new Error('The solver found no win')
  const moves: Move[] = []
  let table = klondike.deal(deal, mode)
  for (const move of step.value.moves) {
    table = applySteps(table, klondike.steps(table, move, mode)!)
    if (klondike.isWon(table) || (goal.kind === 'part' && progressOf(klondike, goal, table, 0).reached)) return { moves, last: move }
    moves.push(move)
  }
  throw new Error('The goal was not reached')
}

/** The game on a day, with a challenge on the table if there are moves. */
async function open(page: Page, today: string, moves?: readonly Move[], path = '/') {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.setFixedTime(new Date(`${today}T10:00:00`))
  const { deal, mode } = challengeOf(today, 'klondike')!
  const save = moves && JSON.stringify({ rules: 'klondike', version: klondike.version, day: today, deal, draw: mode, running: true, told: false, at: moves.length, moves })
  await page.addInitScript((save) => {
    if (save && localStorage.getItem('liberty-solitaire/challenge') === null) localStorage.setItem('liberty-solitaire/challenge', save)
  }, save)
  await page.goto(path)
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByTestId('doors')).toHaveCount(0)
  return errors
}
const calendar = (page: Page) => page.getByRole('dialog', { name: 'Challenges' })
async function toCalendar(page: Page) {
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Challenges' }).click()
}
const about = (page: Page) => page.getByTestId('about')

test('the calendar: past days are open, days to come are not', async ({ page }) => {
  const errors = await open(page, '2027-02-03')
  await toCalendar(page)
  const day = (name: string) => calendar(page).getByRole('button', { name, exact: true })
  await expect(day('3 February, Today')).toHaveAttribute('aria-pressed', 'true')
  await expect(day('4 February')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Month after' })).toBeDisabled()
  await page.getByRole('button', { name: 'Month before' }).click()
  await day('1 January').click()
  await expect(page.getByRole('heading', { name: 'Friday 1 January' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Month before' })).toBeDisabled()
  await expect(page.getByTestId('challenge-klondike')).toBeVisible()
  expect(errors).toEqual([])
})

test('a challenge is played, left, taken up again and replaced', async ({ page }) => {
  await open(page, '2027-01-05')
  await page.keyboard.press('Space')
  const score = page.getByTestId('score')
  await toCalendar(page)
  await page.getByTestId('challenge-klondike').getByRole('button').click()
  await expect(about(page)).toContainText('5 January')
  await page.keyboard.press('Space')
  await page.reload()
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(about(page)).toContainText('5 January')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Back to my game' }).click()
  await expect(about(page)).not.toContainText('5 January')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
  await toCalendar(page)
  await expect(page.getByTestId('challenge-klondike').getByRole('button')).toHaveText('Go on')
  // Another one would end it, so the game asks first.
  await page.getByTestId('challenge-spider').getByRole('button').click()
  await expect(calendar(page).getByRole('alert')).toContainText('5 January')
  await page.getByRole('button', { name: 'Leave it waiting' }).click()
  await page.getByTestId('challenge-klondike').getByRole('button').click()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
  await expect(score).toHaveAttribute('data-value', '0')
})

test('a part of the way: the sign, the mark, and playing on', async ({ page }) => {
  const today = dayWith('part')
  const { moves, last } = almost(today)
  const errors = await open(page, today, moves)
  await expect(about(page)).toContainText('3 of 4')
  await page.locator(`[data-slot="${last.from}"]`).waitFor({ state: 'attached' })
  // The last card of the part goes home by a double click.
  const table = moves.reduce((at, move) => applySteps(at, klondike.steps(at, move, challengeOf(today, 'klondike')!.mode)!), klondike.deal(challengeOf(today, 'klondike')!.deal, challengeOf(today, 'klondike')!.mode))
  const card = page.locator(`[data-card="${table[last.from]!.at(-1)!.id}"]`)
  // At first all cards lie on the stock, and then they are dealt.
  const left = async (of: Locator) => Math.round((await of.boundingBox())!.x)
  const column = await left(page.locator(`[data-slot="${last.from}"]`))
  await expect.poll(() => left(card)).toBe(column)
  await card.dblclick()
  const sign = page.getByRole('dialog', { name: 'Challenge done!' })
  await expect(sign).toBeVisible()
  await sign.getByRole('button', { name: 'Play on' }).click()
  await expect(about(page)).toContainText('4 of 4')
  await page.keyboard.press('n')
  await expect(page.getByTestId('challenge-klondike')).toContainText('Done')
  expect(errors).toEqual([])
})

test('a win ends at the calendar, without points', async ({ page }) => {
  const today = dayWith('win')
  const { moves } = almost(today)
  const errors = await open(page, today, moves)
  await page.keyboard.press('f')
  await expect(page.getByTestId('launch')).toBeVisible()
  await page.waitForTimeout(600)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alertdialog')).toContainText('Done')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('challenge-klondike')).toContainText('Done')
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '0')
  await page.keyboard.press('Escape')
  await expect(about(page)).toContainText('1,000')
  expect(errors).toEqual([])
})

test('a link leads to its day, and a day to come to today', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-10T10:00:00'))
  await page.goto('/#2027-02-03')
  await expect(page.getByText('the challenges of 3 February')).toBeVisible()
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByRole('heading', { name: 'Wednesday 3 February' })).toBeVisible()
  expect(new URL(page.url()).hash).toBe('')
  await page.keyboard.press('Escape')
  await page.evaluate(() => void (location.hash = '#2027-04-01'))
  await expect(page.getByRole('heading', { name: 'Wednesday 10 March' })).toBeVisible()
})

test('by keyboard alone, from the menu to the table', async ({ page }) => {
  await open(page, '2027-01-05')
  await page.keyboard.press('Escape')
  const focused = page.locator(':focus')
  for (let i = 0; i < 20 && (await focused.textContent()) !== 'Challenges'; i++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(focused).toHaveAccessibleName('5 January, Today')
  // The days to come can't be chosen, so right leads across to the challenges, and up and down stay among them.
  await page.keyboard.press('ArrowRight')
  await expect(focused).toHaveAccessibleName(/: Play$/)
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp')
  await expect(focused).toHaveAccessibleName('Klondike: Play')
  await page.keyboard.press('ArrowDown')
  await expect(focused).toHaveAccessibleName('FreeCell: Play')
  await page.keyboard.press('Enter')
  await expect(about(page)).toContainText('FreeCell · 5 January')
  await page.keyboard.press('n')
  await page.keyboard.press('Escape')
  await expect(calendar(page)).toHaveCount(0)
})

test('by controller alone, from the menu to the table and back', async ({ page }) => {
  await plugIn(page)
  await open(page, '2027-01-05')
  const [a, b, down, right, menu] = [0, 1, 13, 15, 9]
  await tap(page, menu)
  const go = async (wanted: Locator) => {
    for (let i = 0; i < 20 && !(await wanted.evaluate((e) => e === document.activeElement)); i++) await tap(page, down)
    await expect(wanted).toBeFocused()
    await tap(page, a)
  }
  await go(page.getByRole('button', { name: 'Challenges' }))
  await tap(page, right)
  await go(page.getByTestId('challenge-tripeaks').getByRole('button'))
  await expect(about(page)).toContainText('TriPeaks · 5 January')
  await tap(page, menu)
  await go(page.getByRole('button', { name: 'Back to my game' }))
  await expect(about(page)).not.toContainText('5 January')
  await tap(page, menu)
  await go(page.getByRole('button', { name: 'Challenges' }))
  await tap(page, b)
  await expect(calendar(page)).toHaveCount(0)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('everything in the calendar fits', async ({ page }) => {
    await open(page, '2027-01-31')
    await toCalendar(page)
    const box = calendar(page)
    expect(await box.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  })
})
