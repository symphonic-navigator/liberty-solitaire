import { expect, test, type Page } from '@playwright/test'
import { Cursor } from '../../src/app/cursor'
import { Game } from '../../src/app/game'
import { KINDS } from '../../src/app/games'
import type { Kind } from '../../src/app/games/kind'
import { applySteps, type Move, type Table } from '../../src/engine/table'
import { route, type Press } from '../support/route'

// Everything that every game but Klondike has to do in a real browser. Klondike has tests of its own.
const NEW = KINDS.filter((kind) => kind.id !== 'klondike')
const DEAL = 1
const KEYS: Record<Press, string> = { press: 'Enter', draw: 'Space', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }

/** The moves that win, up to where the game offers to finish by itself. */
function winning(kind: Kind): Move[] {
  const search = kind.searchWin(kind.deal(DEAL, 1), 1, 1_000_000)
  let step = search.next()
  while (!step.done) step = search.next()
  if (step.value.answer !== 'yes') throw new Error('The solver found no win')
  const moves: Move[] = []
  let table = kind.deal(DEAL, 1)
  for (const move of step.value.moves) {
    if (kind.finish(table, 1)) break
    moves.push(move)
    table = applySteps(table, kind.steps(table, move, 1)!)
  }
  return moves
}

async function enter(page: Page) {
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByTestId('doors')).toHaveCount(0)
}
/** Opens the game with its first deal, just dealt. */
async function open(page: Page, { id, version }: Kind, more: object = {}) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(([id, game]) => {
    if (localStorage.getItem('liberty-solitaire/settings')) return
    localStorage.setItem('liberty-solitaire/settings', JSON.stringify({ game: id, [id!]: { taught: true } }))
    localStorage.setItem(`liberty-solitaire/${id}/game`, game!)
  }, [id, JSON.stringify({ rules: id, version, deal: DEAL, mode: 1, level: 'easy', counted: false, at: 0, moves: [], ...more })])
  await page.goto('/')
  await enter(page)
  return errors
}
const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!
const still = (page: Page) => expect.poll(() => page.evaluate(() => document.getAnimations().length), { intervals: [20] }).toBe(0)

async function drag(page: Page, table: Table, { from, to, count }: Move) {
  await still(page)
  const a = await box(page, `[data-card="${table[from]!.at(-count)!.id}"]`)
  const top = table[to]!.at(-1)
  const b = await box(page, top ? `[data-card="${top.id}"]` : `[data-slot="${to}"]`)
  const grip = { x: a.width / 2, y: a.height * 0.04 }
  await page.mouse.move(a.x + grip.x, a.y + grip.y)
  await page.mouse.down()
  await page.mouse.move(b.x + grip.x + 3, b.y + grip.y + 8, { steps: 3 })
  await page.mouse.up()
}
/** One move by mouse. */
async function byMouse(page: Page, table: Table, move: Move) {
  if (move.from !== 'stock') return drag(page, table, move)
  await still(page)
  const { x, y } = await box(page, '[data-slot=stock]')
  await page.mouse.click(x + 20, y + 20)
}
async function launchAndNext(page: Page) {
  await page.keyboard.press('f')
  await page.keyboard.press('f')
  await expect(page.getByTestId('launch')).toBeVisible()
  await page.waitForTimeout(700)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alertdialog')).toContainText('+1,000')
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '1000')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('launch')).toHaveCount(0)
}

for (const kind of NEW) {
  test.describe(kind.name, () => {
    const moves = winning(kind)

    test('a whole game with the mouse', async ({ page }) => {
      test.setTimeout(120_000)
      const errors = await open(page, kind)
      let table = kind.deal(DEAL, 1)
      for (const move of moves) {
        await byMouse(page, table, move)
        table = applySteps(table, kind.steps(table, move, 1)!)
        const [pile, cards] = Object.entries(table).find(([pile, cards]) => pile === move.to && cards.length) ?? []
        if (pile) await expect(page.locator(`[data-card="${cards!.at(-1)!.id}"]`)).toHaveAttribute('data-pile', pile)
      }
      await launchAndNext(page)
      expect(errors).toEqual([])
    })

    test('a whole game with the keyboard', async ({ page }) => {
      const errors = await open(page, kind)
      const game = new Game({ storage: { get: () => null, set: () => {} }, nextDeal: ({ level }) => ({ deal: DEAL, level, again: false }), now: () => 0 })
      game.switchTo(kind.id)
      const cursor = new Cursor(game)
      cursor.press()
      const presses = moves.flatMap((move) => route(game, cursor, move))
      for (const press of ['press' as const, ...presses]) await page.keyboard.press(KEYS[press])
      await launchAndNext(page)
      expect(errors).toEqual([])
    })

    test('chosen in the menu: offers the tutorial once, which can be played by mouse to its end', async ({ page }) => {
      await page.goto('/')
      await enter(page)
      await page.keyboard.press('Space')
      const choose = async (name: string) => {
        await page.getByRole('button', { name: 'Menu' }).click()
        await page.getByRole('button', { name, exact: true }).click()
      }
      await choose(kind.name)
      await page.getByRole('button', { name: 'Show me' }).click()
      for (const [at, { table, moves }] of kind.lessons.entries()) {
        await expect(page.getByTestId('about')).toContainText(`${at + 1} of ${kind.lessons.length}`)
        let now = table
        for (const move of moves) {
          await byMouse(page, now, move)
          now = applySteps(now, kind.steps(now, move, 1)!)
        }
        const last = at === kind.lessons.length - 1
        await page.getByTestId('lesson').getByRole('button', { name: last ? 'Play' : 'Next' }).click()
      }
      await expect(page.getByTestId('lesson')).toHaveCount(0)
      await expect(page.getByTestId('about')).toContainText('every deal can be won')
      await choose('Klondike')
      await expect(page.locator('[data-pile=waste]')).toHaveCount(1)
      await choose(kind.name)
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })

    test('the tutorial with nothing but Enter', async ({ page }) => {
      await open(page, kind)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'How to play' }).click()
      const lesson = page.getByTestId('lesson')
      for (let at = 0; at < kind.lessons.length; at++) {
        await expect(page.getByTestId('about')).toContainText(`${at + 1} of ${kind.lessons.length}`)
        for (let i = 0; i < 9 && !(await lesson.getByRole('button', { name: /Next|Play/ }).count()); i++) await page.keyboard.press('Enter')
        await page.keyboard.press('Enter')
      }
      await expect(lesson).toHaveCount(0)
    })

    test('hint, undo, reload and giving up', async ({ page }) => {
      await open(page, kind)
      await page.keyboard.press('h')
      const lit = page.locator('.hinted, [data-slot].border-petrol')
      await expect(lit.first()).toBeVisible()
      await byMouse(page, kind.deal(DEAL, 1), moves[0]!)
      await expect(lit).toHaveCount(0)
      const undo = page.getByRole('button', { name: 'Undo' })
      await expect(undo).toBeEnabled()
      await page.reload()
      await enter(page)
      await expect(undo).toBeEnabled()
      await page.keyboard.press('Control+z')
      await expect(undo).toBeDisabled()
      await page.keyboard.press('Control+Shift+z')
      await page.keyboard.press('n')
      await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click()
      await expect(page.getByRole('dialog')).toContainText('This deal could have been won.')
      await page.getByRole('button', { name: /Try it again/ }).click()
      await expect(page.getByTestId('about')).toContainText('no points')
    })

    test('the launch with reduced motion, and a phone', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const errors = await open(page, kind, { at: moves.length, moves })
      await page.keyboard.press('f')
      await page.keyboard.press('f')
      await expect(page.getByRole('alertdialog')).toContainText('+1,000')
      expect(errors).toEqual([])
    })
  })
}
