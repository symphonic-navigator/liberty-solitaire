import { expect, test, type Page } from '@playwright/test'
import { vegasKind } from '../../src/app/games/vegas'
import { applySteps, type Move, type Table } from '../../src/engine/table'
import { klondike, type Draw } from '../../src/rules/klondike/rules'
import { turnsLeft } from '../../src/rules/klondike/vegas'

const DEAL = 12
const save = (draw: Draw, moves: readonly Move[] = [], deal = DEAL) =>
  JSON.stringify({ rules: 'klondike', version: 1, deal, draw, level: 'easy', counted: false, vegas: true, at: moves.length, moves })

/** A deal that the hints win within the passes, up to where the game offers to finish. */
function winning(draw: Draw): { deal: number; moves: Move[] } {
  for (let deal = 1; deal < 400; deal++) {
    let table: Table = klondike.deal(deal, { draw })
    const moves: Move[] = []
    for (;;) {
      const kind = vegasKind(turnsLeft(draw, moves))
      if (kind.finish(table, draw)) return { deal, moves }
      const move = kind.suggest(table, draw, moves)
      if (!move) break
      table = applySteps(table, kind.steps(table, move, draw)!)
      moves.push(move)
    }
  }
  throw new Error('no win')
}

async function open(page: Page, game: string | null, settings: object = { vegas: true }) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(([game, settings]) => {
    if (localStorage.getItem('liberty-solitaire/settings')) return
    localStorage.setItem('liberty-solitaire/settings', settings!)
    if (game) localStorage.setItem('liberty-solitaire/game', game)
  }, [game, JSON.stringify(settings)])
  await page.goto('/')
  await enter(page)
  return errors
}
async function enter(page: Page) {
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByTestId('doors')).toHaveCount(0)
}
const cash = (page: Page) => page.getByTestId('cash')
const balance = (page: Page) => page.getByTestId('balance')
const waste = (page: Page) => page.locator('[data-pile=waste][data-card]')
const stock = (page: Page) => page.locator('[data-pile=stock][data-card]')

test('chosen in the menu, played for the next deal, cashed out and counted', async ({ page }) => {
  const errors = await open(page, null, {})
  await expect(page.getByTestId('score')).toBeVisible()
  await page.keyboard.press('Escape')
  const menu = page.getByRole('dialog')
  await menu.getByRole('button', { name: 'Draw 3' }).click()
  await expect(menu.getByTestId('odds')).toBeVisible()
  await menu.getByRole('button', { name: 'Vegas' }).click()
  await expect(menu.getByTestId('stakes')).toHaveText('US$52 to play, US$5 for each card home. Three times through the stock.'.replaceAll('US$', '$'))
  await expect(menu.getByTestId('odds')).toHaveCount(0)
  await expect(menu.getByRole('checkbox')).toHaveCount(0)
  await menu.getByRole('button', { name: 'New game' }).click()
  await expect(page.getByTestId('about')).toHaveText('Vegas · Draw 3 · pass 1 of 3')
  await expect(page.getByTestId('score')).toHaveCount(0)
  await expect(balance(page)).toHaveAttribute('data-value', '0')
  await page.keyboard.press('Space')
  await expect(cash(page)).toHaveAttribute('data-value', '-52')
  await expect(balance(page)).toHaveAttribute('data-value', '-52')
  await page.keyboard.press('n')
  await expect(page.getByRole('dialog')).toContainText('Cards home: 0. You cash out with -$52.')
  await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click()
  await expect(page.getByTestId('cashed')).toHaveText('Cards home: 0. This game: -$52.')
  await expect(page.getByRole('dialog')).toContainText(/endless passes/, { timeout: 20_000 })
  await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click()
  await expect(cash(page)).toHaveAttribute('data-value', '0')
  await expect(balance(page)).toHaveAttribute('data-value', '-52')
  await page.reload()
  await enter(page)
  await expect(balance(page)).toHaveAttribute('data-value', '-52')

  // Not with Esc: about one random deal in 80 has nothing to earn, and Esc would close the message that says so.
  await page.getByRole('button', { name: 'Menu' }).click()
  await menu.getByRole('button', { name: 'Statistics' }).click()
  const numbers = page.getByTestId('vegas-numbers')
  await expect(numbers.getByRole('row').nth(1)).toHaveText('Played–11')
  await expect(numbers.getByRole('row').nth(2)).toHaveText('Balance–-$52-$52')
  await page.getByRole('button', { name: 'Back to zero' }).click()
  await page.getByRole('button', { name: 'Back to zero' }).click()
  await expect(numbers).toHaveCount(0)
  await expect(balance(page)).toHaveAttribute('data-value', '0')
  expect(errors).toEqual([])
})

test('draw 1 by mouse: one pass, then the stock is closed, and Undo opens it', async ({ page }) => {
  const errors = await open(page, save(1))
  const box = (await page.locator('[data-slot=stock]').boundingBox())!
  for (let i = 0; i < 26; i++) await page.mouse.click(box.x + 20, box.y + 20)
  await expect(stock(page)).toHaveCount(0)
  await expect(waste(page)).toHaveCount(24)
  await expect(page.getByTestId('spent')).toHaveCount(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(waste(page)).toHaveCount(23)
  expect(errors).toEqual([])
})

test('draw 3 by keyboard: three passes, counted in the header', async ({ page }) => {
  const errors = await open(page, save(3))
  const about = page.getByTestId('about')
  for (let pass = 1; pass <= 3; pass++) {
    await expect(about).toContainText(`pass ${pass} of 3`)
    await expect(page.getByTestId('spent')).toHaveCount(pass === 3 ? 1 : 0)
    for (let i = 0; i < 8; i++) await page.keyboard.press('Space')
    await expect(waste(page)).toHaveCount(24)
    await page.keyboard.press('Space')
    await expect(waste(page)).toHaveCount(pass === 3 ? 24 : 0)
  }
  // Back over the turnover, which gives the pass back.
  for (let i = 0; i < 9; i++) await page.keyboard.press('Control+z')
  await expect(about).toContainText('pass 2 of 3')
  await page.keyboard.press('Space')
  await expect(about).toContainText('pass 3 of 3')
  expect(errors).toEqual([])
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('by touch: the pass and both sums can be seen, and nothing runs off the side', async ({ page }) => {
    const errors = await open(page, save(1))
    const box = (await page.locator('[data-slot=stock]').boundingBox())!
    for (let i = 0; i < 26; i++) await page.touchscreen.tap(box.x + 10, box.y + 10)
    await expect(waste(page)).toHaveCount(24)
    await expect(balance(page)).toBeVisible()
    await expect(page.getByText('Vegas · Draw 1 · pass 1 of 1 · This game -$52')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    expect(errors).toEqual([])
  })
})

test('by controller: draws through the one pass, and no further', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = { index: 0, id: 'Xbox Wireless Controller', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
    Object.assign(window, { pad })
    navigator.getGamepads = () => [pad] as unknown as Gamepad[]
  })
  const errors = await open(page, save(1))
  await page.evaluate(async () => {
    const { pad } = window as unknown as { pad: { buttons: object[] } }
    const frames = () => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))
    for (let i = 0; i < 27; i++) {
      pad.buttons[2] = { pressed: true, value: 1 }
      await frames()
      pad.buttons[2] = { pressed: false, value: 0 }
      await frames()
    }
  })
  await expect(waste(page)).toHaveCount(24)
  expect(errors).toEqual([])
})

test('all 52 home: +$208, and the towers start', async ({ page }) => {
  const { deal, moves } = winning(3)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors = await open(page, save(3, moves, deal))
  await page.keyboard.press('f')
  await page.keyboard.press('f')
  const sign = page.getByRole('alertdialog')
  await expect(sign).toContainText('+$208')
  await expect(sign.getByTestId('balance')).toHaveAttribute('data-value', '208')
  await sign.getByRole('button', { name: 'New game' }).click()
  await expect(balance(page)).toHaveAttribute('data-value', '208')
  expect(errors).toEqual([])
})

test('a link opens the deal by Vegas rules, without money, and it can be passed on', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#V3-20417')
  await expect(page.getByTestId('doors')).toContainText('Waiting for you: Klondike, Vegas, Draw 3, deal V3-20417')
  await enter(page)
  await expect(page.getByTestId('about')).toHaveText('Vegas · Draw 3 · pass 1 of 3 · no money · chosen by number')
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Deal number', exact: true }).click()
  await expect(page.getByText('On the table: V3-20417')).toBeVisible()
  await page.getByLabel('A number or a code').fill('v1-7')
  await page.getByRole('button', { name: 'Play this deal' }).click()
  await expect(page.getByTestId('about')).toHaveText('Vegas · Draw 1 · pass 1 of 1 · no money · chosen by number')
  expect(errors).toEqual([])
})

test('says when there is nothing more to earn', async ({ page }) => {
  // Every hint, until there is none: then the passes are used up.
  const moves: Move[] = []
  let table: Table = klondike.deal(3, { draw: 1 })
  for (;;) {
    const kind = vegasKind(turnsLeft(1, moves))
    let move = kind.suggest(table, 1, moves)
    if (!move) {
      const search = kind.searchWay(table, 1, 60_000)
      let step = search.next()
      while (!step.done) step = search.next()
      move = step.value?.[0] ?? null
    }
    if (!move) break
    table = applySteps(table, kind.steps(table, move, 1)!)
    moves.push(move)
  }
  const errors = await open(page, save(1, moves, 3))
  await expect(page.getByRole('alert')).toContainText('The bank is closing.')
  await expect(page.getByRole('alert')).toContainText('Nothing more to earn here')
  expect(errors).toEqual([])
})
