import { expect, test, type Page } from '@playwright/test'
import { applySteps, type Move, type Table } from '../../src/engine/table'
import { klondike } from '../../src/rules/klondike/rules'
import { BLOCKED_DEAL, LOST_DEAL, playByHints, playHastily } from '../support/hasty'
import list from '../../src/app/deals/klondike.json' with { type: 'json' }
import won from '../support/won-game.json' with { type: 'json' }

const moves = won.moves as Move[]
const options = { draw: 1 as const }

/** Steps through the lift doors. */
async function enter(page: Page) {
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByTestId('doors')).toHaveCount(0)
}

const save = (deal: number, more: object = {}) =>
  JSON.stringify({ rules: 'klondike', version: 1, deal, draw: 1, level: 'easy', counted: false, at: 0, moves: [], ...more })

/** Opens the game with a known deal, just dealt. */
async function open(page: Page, game = save(won.deal)) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript((text) => {
    if (localStorage.getItem('liberty-solitaire/game') === null) localStorage.setItem('liberty-solitaire/game', text)
  }, game)
  await page.goto('/')
  await enter(page)
  await expect(page.locator('[data-card]')).toHaveCount(52)
  return errors
}

const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!

/** Nothing moves any more, so what is measured is where it will be pressed. */
const still = (page: Page) => expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0)

async function drag(page: Page, table: Table, { from, to, count }: Move) {
  await still(page)
  const card = table[from]!.at(-count)!
  const a = await box(page, `[data-card="${card.id}"]`)
  const top = table[to]!.at(-1)
  const b = await box(page, top ? `[data-card="${top.id}"]` : `[data-slot="${to}"]`)
  const grip = { x: a.width / 2, y: a.height * 0.06 }
  await page.mouse.move(a.x + grip.x, a.y + grip.y)
  await page.mouse.down()
  await page.mouse.move(b.x + grip.x + 3, b.y + grip.y + 12, { steps: 4 })
  await page.mouse.up()
}


async function playAll(page: Page) {
  let table = klondike.deal(won.deal, options)
  for (const move of moves) {
    if (move.from === 'stock' || move.to === 'stock') {
      const { x, y } = await box(page, '[data-slot=stock]')
      await page.mouse.click(x + 20, y + 20)
    } else await drag(page, table, move)
    table = applySteps(table, klondike.steps(table, move, options)!)
    const top = table[move.to]!.at(-1)!
    await expect(page.locator(`[data-card="${top.id}"]`)).toHaveAttribute('data-pile', move.to)
  }
}

test('a full game, played with the mouse, is won and the score goes up', async ({ page }) => {
  const errors = await open(page)
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '0')
  await expect(page.getByRole('button', { name: 'Finish' })).toHaveCount(0)
  await playAll(page)
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.keyboard.press('f')
  await expect(page.getByTestId('launch')).toBeVisible()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await page.waitForTimeout(600)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog')).toContainText('+1,000')
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '1000')
  await page.getByRole('alertdialog').getByRole('button', { name: 'New game' }).click()
  await expect(page.locator('[data-pile=stock]')).toHaveCount(24)
  await expect(page.getByTestId('doors')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('score')).toHaveAttribute('data-value', '1000')
  expect(errors).toEqual([])
})

test('a game left in the middle is there again', async ({ page }) => {
  await open(page)
  await page.keyboard.press('Space')
  await page.keyboard.press('Space')
  await page.keyboard.press('Control+z')
  await page.reload()
  await enter(page)
  await expect(page.locator('[data-pile=waste]')).toHaveCount(1)
  await page.keyboard.press('Control+Shift+z')
  await expect(page.locator('[data-pile=waste]')).toHaveCount(2)
})

test('an illegal move glides back, and Escape drops a held card', async ({ page }) => {
  await open(page)
  const table = klondike.deal(won.deal, options)
  // The Pilot on column 3 has no business on a foundation.
  const card = `[data-card="${table.column3!.at(-1)!.id}"]`
  await still(page)
  const home = await box(page, card)
  await drag(page, table, { from: 'column3', to: 'star', count: 1 })
  await expect.poll(async () => (await box(page, card)).x).toBeCloseTo(home.x, 0)
  await page.mouse.move(home.x + 20, home.y + 10)
  await page.mouse.down()
  await page.mouse.move(home.x + 300, home.y + 50, { steps: 3 })
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await box(page, card)).x).toBeCloseTo(home.x, 0)
  await page.mouse.up()
  await expect(page.locator(card)).toHaveAttribute('data-pile', 'column3')
})

test('a double click sends a card home', async ({ page }) => {
  await open(page)
  await still(page)
  const homeMove = moves.findIndex((m) => ['sun', 'comet', 'moon', 'star'].includes(m.to))
  let table = klondike.deal(won.deal, options)
  for (const move of moves.slice(0, homeMove)) {
    if (move.from === 'stock') await page.keyboard.press('Space')
    else await drag(page, table, move)
    table = applySteps(table, klondike.steps(table, move, options)!)
  }
  const { from, to } = moves[homeMove]!
  const card = page.locator(`[data-card="${table[from]!.at(-1)!.id}"]`)
  await card.dblclick()
  await expect(card).toHaveAttribute('data-pile', to)
})

test('asks before it leaves a running game, and switches language and draw mode', async ({ page }) => {
  await open(page)
  await page.keyboard.press('Space')
  await page.keyboard.press('n')
  await expect(page.getByRole('dialog')).toContainText('Start a new game?')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Menu' }).click()
  await expect(page.getByText('Music made with ElevenLabs')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Source code on GitHub' })).toHaveAttribute('href', 'https://github.com/symphonic-navigator/liberty-solitaire')
  await page.getByRole('button', { name: /Draw 3/ }).click()
  await page.getByRole('button', { name: 'Sound and language' }).click()
  await page.getByRole('button', { name: 'Deutsch' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Ab dem nächsten Blatt')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Klang und Sprache' })).toBeFocused()
  await page.keyboard.press('Escape')
  await page.keyboard.press('n')
  await page.getByRole('dialog', { name: 'Neues Spiel beginnen?' }).getByRole('button', { name: 'Neues Spiel' }).click()
  await expect(page.getByRole('dialog')).toContainText('Dieses Blatt wäre lösbar gewesen.')
  await page.getByRole('dialog').getByRole('button', { name: 'Neues Spiel' }).click()
  await page.keyboard.press('Space')
  await expect(page.locator('[data-pile=waste]')).toHaveCount(3)
})

test('runs where the browser keeps nothing', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied') } }))
  await open(page)
  await expect(page.getByRole('alert')).toContainText('You can play all the same.')
  await page.keyboard.press('Space')
  await expect(page.locator('[data-pile=waste]')).toHaveCount(1)
})

test('fast clicks on the stock all count', async ({ page }) => {
  await open(page)
  await still(page)
  const { x, y } = await box(page, '[data-slot=stock]')
  for (let i = 0; i < 5; i++) await page.mouse.click(x + 20, y + 20)
  await expect(page.locator('[data-pile=waste]')).toHaveCount(5)
})

test('with reduced motion a win shows its final picture at once, and a new game follows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((save) => {
    if (!localStorage.getItem('liberty-solitaire/game')) localStorage.setItem('liberty-solitaire/game', save)
  }, JSON.stringify({ rules: 'klondike', version: 1, deal: won.deal, draw: 1, counted: true, at: moves.length, moves }))
  await page.goto('/')
  await enter(page)
  await page.keyboard.press('f')
  await page.keyboard.press('f')
  await page.getByRole('alertdialog').getByRole('button', { name: 'New game' }).click()
  await expect(page.getByTestId('launch')).toHaveCount(0)
  await expect(page.locator('[data-pile=stock]')).toHaveCount(24)
})

test('a lost game says so, and undo leads out of it', async ({ page }) => {
  const played = playHastily(LOST_DEAL)
  await page.addInitScript((save) => localStorage.setItem('liberty-solitaire/game', save),
    JSON.stringify({ rules: 'klondike', version: 1, deal: LOST_DEAL, draw: 1, counted: true, at: played.length, moves: played }))
  await page.goto('/')
  await enter(page)
  const message = page.getByRole('alert')
  await expect(message).toContainText('This game is lost')
  await message.getByRole('button', { name: 'Close' }).click()
  await page.keyboard.press('Space')
  await expect(message).toHaveCount(0)
  for (let i = 0; i < played.length; i++) await page.keyboard.press('Control+z')
  await expect(page.locator('.lost')).toHaveCount(0)
})

test('a game with every card face up and a blocked stock says that it is lost', async ({ page }) => {
  const { moves } = playByHints(BLOCKED_DEAL, 3)
  await page.addInitScript((save) => localStorage.setItem('liberty-solitaire/game', save),
    JSON.stringify({ rules: 'klondike', version: 1, deal: BLOCKED_DEAL, draw: 3, counted: true, at: moves.length, moves }))
  await page.goto('/')
  await enter(page)
  await expect(page.getByRole('alert')).toContainText('every card is face up')
})

test('levels, odds and points: chosen in the menu, shown with the next deal', async ({ page }) => {
  await open(page)
  const about = page.getByTestId('about')
  await expect(about).toContainText('Easy · 1,000')
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: /Hard/ }).click()
  await expect(page.getByTestId('odds')).toHaveText('1 in 5 can’t be won')
  await page.keyboard.press('Escape')
  await page.keyboard.press('n')
  await expect(about).toHaveText('Hard · 2,500 · 1 in 5 can’t be won')
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByLabel('Solvable deals only').check()
  await expect(page.getByTestId('odds')).toHaveText('every deal can be won')
  await page.keyboard.press('Escape')
  await page.keyboard.press('n')
  await expect(about).toHaveText('Hard · no points · every deal can be won')
})

const truths = [
  ['winnable', 'This deal could have been won.'],
  ['unwinnable', 'This one could not be won.'],
] as const
for (const [kind, text] of truths) {
  test(`giving up tells the truth about a deal that is ${kind}`, async ({ page }) => {
    await open(page, save(list[1].levels.easy[kind][0]!))
    await page.keyboard.press('Space')
    await page.keyboard.press('n')
    await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click()
    const truth = page.getByRole('dialog')
    await expect(truth).toContainText(text)
    const again = truth.getByRole('button', { name: /Try it again/ })
    if (kind === 'unwinnable') {
      await expect(again).toHaveCount(0)
      await truth.getByRole('button', { name: 'New game' }).click()
    } else {
      await again.click()
      await expect(page.getByTestId('about')).toHaveText('Easy · no points')
    }
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('[data-pile=stock]')).toHaveCount(24)
  })
}

test('in a game that only looks stuck, a hint lights up a card on its foundation, and it can be taken back', async ({ page }) => {
  const { moves, table } = playByHints(1466, 1)
  await page.addInitScript((save) => localStorage.setItem('liberty-solitaire/game', save),
    JSON.stringify({ rules: 'klondike', version: 1, deal: 1466, draw: 1, counted: true, at: moves.length, moves }))
  await page.goto('/')
  await enter(page)
  await page.keyboard.press('h')
  const lit = page.locator('.card.hinted')
  await expect(lit).toHaveCount(1)
  const pile = await lit.getAttribute('data-pile')
  expect(['sun', 'comet', 'moon', 'star']).toContain(pile)
  const home = page.locator(`[data-pile=${pile}]`)
  await expect(home).toHaveCount(table[pile!]!.length)
  const from = (await lit.boundingBox())!
  const to = (await page.locator('[data-slot].border-petrol, .card.aim').first().boundingBox())!
  await page.mouse.move(from.x + 20, from.y + 20)
  await page.mouse.down()
  await page.mouse.move(to.x + 30, to.y + 30, { steps: 5 })
  await page.mouse.up()
  await expect(home).toHaveCount(table[pile!]!.length - 1)
})

test('a hint lights up cards and their place, until the next move', async ({ page }) => {
  await open(page)
  await page.keyboard.press('h')
  const lit = page.locator('.hinted, [data-slot].border-petrol')
  await expect(lit.first()).toBeVisible()
  await page.keyboard.press('Space')
  await expect(lit).toHaveCount(0)
})
