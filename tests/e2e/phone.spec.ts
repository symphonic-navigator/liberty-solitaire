import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { KINDS } from '../../src/app/games'
import type { Kind } from '../../src/app/games/kind'
import { applySteps, type Move, type Table } from '../../src/engine/table'
import ways from '../support/tap-ways.json' with { type: 'json' }

// The game on a phone, played with a finger.
const UPRIGHT = { width: 390, height: 664 }
const SIDEWAYS = { width: 844, height: 340 }
test.use({ viewport: UPRIGHT, hasTouch: true, isMobile: true })

const wayOf = ({ id }: Kind) => (ways as Partial<Record<string, { deal: number; moves: Move[] }>>)[id]
const PLAYED = KINDS.filter(wayOf)

async function open(page: Page, { id, version }: Kind, deal: number, settings: object = {}, game: object = {}) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(([settings, key, game]) => {
    if (localStorage.getItem('liberty-solitaire/settings')) return
    localStorage.setItem('liberty-solitaire/settings', settings!)
    localStorage.setItem(key!, game!)
  }, [JSON.stringify({ game: id, sounds: 0, music: false, speed: 'none', [id]: { taught: true }, ...settings }), `liberty-solitaire/${id === 'klondike' ? '' : `${id}/`}game`,
    JSON.stringify({ rules: id, version, deal, [id === 'klondike' ? 'draw' : 'mode']: 1, level: 'easy', counted: false, at: 0, moves: [], ...game })])
  await page.goto('/')
  await page.getByTestId('doors').getByRole('button').tap()
  await expect(page.getByTestId('doors')).toHaveCount(0)
  return errors
}
const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!
const spotOf = (table: Table, { from, to, count }: Move) => (from === 'stock' || to === 'stock' ? '[data-slot=stock]' : `[data-card="${table[from]!.at(-count)!.id}"]`)

async function lies(page: Page, table: Table, { from, to }: Move) {
  for (const pile of [from, to]) await expect(page.locator(`[data-card][data-pile=${pile}]`)).toHaveCount(table[pile]!.length)
}
/** A player who only taps. A second tap on the spot of the last one has to wait, or it would count as half of a double tap. */
function tapper(page: Page) {
  let last = { x: 0, y: 0 }
  return async (table: Table, move: Move) => {
    const at = await box(page, spotOf(table, move))
    const spot = { x: at.x + at.width / 2, y: at.y + 8 }
    if (Math.hypot(spot.x - last.x, spot.y - last.y) < 24) await page.waitForTimeout(360)
    last = spot
    await page.touchscreen.tap(spot.x, spot.y)
  }
}
async function finish(page: Page) {
  await page.getByRole('button', { name: 'Finish' }).tap()
  await expect(page.getByTestId('launch')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('alertdialog')).toContainText('+1,000', { timeout: 15_000 })
  const sign = await box(page, '[role=alertdialog]')
  const { width, height } = page.viewportSize()!
  expect(sign.x).toBeGreaterThanOrEqual(0)
  expect(sign.y).toBeGreaterThanOrEqual(0)
  expect(sign.x + sign.width).toBeLessThanOrEqual(width)
  expect(sign.y + sign.height).toBeLessThanOrEqual(height)
}

/** A finger that goes down, moves and comes up again. */
async function finger(page: Page) {
  const touch: CDPSession = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  return send
}

for (const kind of PLAYED) {
  // One game in each position; the layout tests cover the other one.
  const [tapping, dragging] = kind.id === 'spider' ? [SIDEWAYS, UPRIGHT] : [UPRIGHT, SIDEWAYS]
  test(`${kind.name}: a whole game by taps alone`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize(tapping)
    const { deal, moves } = wayOf(kind)!
    const errors = await open(page, kind, deal)
    const tap = tapper(page)
    let table = kind.deal(deal, 1)
    for (const move of moves) {
      await tap(table, move)
      table = applySteps(table, kind.steps(table, move, 1)!)
      await lies(page, table, move)
    }
    await finish(page)
    expect(errors).toEqual([])
  })

  test(`${kind.name}: a whole game by dragging alone`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize(dragging)
    const { deal, moves } = wayOf(kind)!
    const errors = await open(page, kind, deal, { oneClick: false })
    const touch = await finger(page)
    let table = kind.deal(deal, 1)
    for (const move of moves) {
      const from = await box(page, spotOf(table, move))
      if (move.from === 'stock' || move.to === 'stock') await page.touchscreen.tap(from.x + 15, from.y + 15)
      else {
        const top = table[move.to]!.at(-1)
        const to = await box(page, top ? `[data-card="${top.id}"]` : `[data-slot="${move.to}"]`)
        const start = { x: from.x + from.width / 2, y: from.y + 8 }
        // The finger goes to the middle of the goal, and the card floats above it.
        const goal = { x: to.x + to.width / 2, y: to.y + to.height / 2 }
        await touch('touchStart', start.x, start.y)
        await touch('touchMove', (start.x + goal.x) / 2, (start.y + goal.y) / 2)
        await touch('touchMove', goal.x, goal.y)
        await touch('touchEnd')
      }
      table = applySteps(table, kind.steps(table, move, 1)!)
      await lies(page, table, move)
    }
    await finish(page)
    expect(errors).toEqual([])
  })
}

const klondike = KINDS.find(({ id }) => id === 'klondike')!

test('the held card floats above the finger, and turning the phone puts it back', async ({ page }) => {
  const errors = await open(page, klondike, 1)
  const touch = await finger(page)
  const card = `[data-card="${klondike.deal(1, 1).column7!.at(-1)!.id}"]`
  const home = await box(page, card)
  await touch('touchStart', home.x + 20, home.y + 10)
  await touch('touchMove', home.x - 60, home.y + 150)
  await expect.poll(async () => (await box(page, card)).x).toBeLessThan(home.x - 50)
  expect((await box(page, card)).y + 10).toBeLessThan(home.y + 120)
  await page.setViewportSize(SIDEWAYS)
  await touch('touchEnd')
  await expect(page.locator(card)).toHaveAttribute('data-pile', 'column7')
  const slot = await box(page, '[data-slot=column7]')
  await expect.poll(async () => (await box(page, card)).x).toBeCloseTo(slot.x, 0)
  expect(errors).toEqual([])
})

test('a button answers right after a quick flick on the table', async ({ page }) => {
  await open(page, klondike, 1, { oneClick: false })
  const touch = await finger(page)
  const { x, y } = await box(page, '[data-slot=column7]')
  const music = page.getByRole('button', { name: 'Music' })
  for (const pressed of ['true', 'false', 'true', 'false', 'true']) {
    await touch('touchStart', x + 20, y + 20)
    await touch('touchMove', x - 50, y + 60)
    await touch('touchMove', x - 100, y + 100)
    await touch('touchEnd')
    await music.tap()
    await expect(music).toHaveAttribute('aria-pressed', pressed)
  }
})

test('a double tap moves one card only, and a tap beside a card counts for it', async ({ page }) => {
  const { deal, moves } = wayOf(klondike)!
  await open(page, klondike, deal)
  let table = klondike.deal(deal, 1)
  for (const move of moves) {
    const { x, y, width } = await box(page, spotOf(table, move))
    const after = applySteps(table, klondike.steps(table, move, 1)!)
    if (move.from.startsWith('column')) {
      // In the gap to the left of the card, twice.
      await page.touchscreen.tap(x - 1, y + 8)
      await page.touchscreen.tap(x - 1, y + 8)
      await lies(page, after, move)
      await page.waitForTimeout(100)
      await lies(page, after, move)
      await page.getByRole('button', { name: 'Undo' }).tap()
      await lies(page, table, move)
      return
    }
    await page.touchscreen.tap(x + width / 2, y + 8)
    table = after
    await lies(page, table, move)
  }
})

test('the phone may be turned in the middle of a game and of a launch', async ({ page }) => {
  const { deal, moves } = wayOf(klondike)!
  const errors = await open(page, klondike, deal)
  await page.locator('[data-slot=stock]').tap({ position: { x: 20, y: 20 }, force: true })
  await page.setViewportSize(SIDEWAYS)
  await expect(page.locator('[data-pile=waste]')).toHaveCount(1)
  await page.getByRole('button', { name: 'Undo' }).tap()
  const tap = tapper(page)
  let table = klondike.deal(deal, 1)
  for (const move of moves) {
    await tap(table, move)
    table = applySteps(table, klondike.steps(table, move, 1)!)
    await lies(page, table, move)
  }
  await page.getByRole('button', { name: 'Finish' }).tap()
  await expect(page.getByTestId('launch')).toBeVisible({ timeout: 15_000 })
  await page.setViewportSize(UPRIGHT)
  await expect(page.getByRole('alertdialog')).toContainText('+1,000', { timeout: 15_000 })
  expect(errors).toEqual([])
})

const SIZES = [[360, 560], [390, 664], [430, 740], [640, 300], [844, 340], [930, 380]] as const

test('the sign for a deal from a link is clear of the button and the lintel', async ({ page }) => {
  await page.goto('/#K3-20417')
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height })
    const sign = await box(page, '[data-testid=doors] > p')
    expect(sign.y + sign.height).toBeLessThan((await box(page, '[data-testid=doors] button')).y)
    expect(sign.y).toBeGreaterThan(height * 0.2)
  }
})

for (const language of ['en', 'de', 'fr', 'es', 'it']) {
  test(`everything fits on every phone: ${language}`, async ({ page }) => {
    await open(page, klondike, 1, { language, counters: true, vegas: true }, { vegas: true })
    /** Buttons that are too small, cut off, or outside; and anything that lies over something else in the bars. */
    const wrong = () => page.evaluate(() => {
      const list: string[] = []
      const dialog = document.querySelector('dialog[open]')
      const buttons = [...(dialog ?? document).querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent || dialog)
      const seen = buttons.filter((b) => b.getBoundingClientRect().width > 0)
      for (const b of seen) {
        const { left, right, top, bottom, height } = b.getBoundingClientRect()
        const what = `${innerWidth}x${innerHeight} ${b.ariaLabel ?? b.textContent}`
        if (height < 43.5) list.push(`${what}: only ${height} high`)
        if (b.scrollWidth > b.clientWidth + 1) list.push(`${what}: text cut off`)
        if (left < 0 || right > innerWidth || (!dialog && (top < 0 || bottom > innerHeight))) list.push(`${what}: outside`)
      }
      const bars = [...document.querySelectorAll('header > *, footer button')].map((e) => [e, e.getBoundingClientRect()] as const).filter(([, r]) => r.width > 0)
      if (!dialog) for (const [a, r] of bars) for (const [b, q] of bars)
        if (a !== b && r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) list.push(`${innerWidth}x${innerHeight}: ${a.textContent} over ${b.textContent}`)
      if (document.documentElement.scrollWidth > innerWidth) list.push('the page scrolls')
      return list
    })
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      expect(await wrong()).toEqual([])
      await page.locator('header button').last().tap()
      const pages = page.locator('dialog [data-page]')
      expect(await wrong()).toEqual([])
      for (let i = 0; i < await pages.count(); i++) {
        await pages.nth(i).tap()
        expect(await wrong()).toEqual([])
        await page.keyboard.press('Escape')
      }
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
  })
}
