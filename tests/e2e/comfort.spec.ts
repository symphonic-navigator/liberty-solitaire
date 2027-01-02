import { expect, test, type Page } from '@playwright/test'
import { handed, type Kind } from '../../src/app/games/kind'
import { KINDS } from '../../src/app/games'
import { targetsOf } from '../../src/app/cursor'
import { applySteps, type Move, type Table } from '../../src/engine/table'

// The comfort settings in a real browser, in every game.
const DEAL = 1

async function open(page: Page, { id, version }: Kind, settings: object = {}) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(([settings, key, game]) => {
    if (localStorage.getItem('liberty-solitaire/settings')) return
    localStorage.setItem('liberty-solitaire/settings', settings!)
    localStorage.setItem(key!, game!)
  }, [JSON.stringify({ game: id, sounds: 0, music: false, [id]: { taught: true }, ...settings }), `liberty-solitaire/${id === 'klondike' ? '' : `${id}/`}game`,
    JSON.stringify({ rules: id, version, deal: DEAL, [id === 'klondike' ? 'draw' : 'mode']: 1, level: 'easy', counted: false, at: 0, moves: [] })])
  await page.goto('/')
  await page.getByRole('button', { name: 'Step in' }).click()
  await expect(page.getByTestId('doors')).toHaveCount(0)
  return errors
}
const still = (page: Page) => expect.poll(() => page.evaluate(() => document.getAnimations().length), { intervals: [20] }).toBe(0)

/** Pyramid counts its passes with piles that nobody sees. */
const shown = (table: Table) => Object.entries(table).filter(([pile]) => pile !== 'passes' && pile !== 'past')

/** A game in which each move goes where one click sends it, as far as it leads. */
function clicks(kind: Kind, most: number) {
  let table = kind.deal(DEAL, 1)
  const made: { table: Table; move: Move; after: Table }[] = []
  const seen = new Set<string>()
  while (made.length < most) {
    const legal = kind.legalMoves(table, 1)
    const choices = legal.filter((m) => m.from !== 'stock' && m.to !== 'stock' && !kind.board.homes.includes(m.from) && targetsOf(kind, kind.board, table, legal, { pile: m.from, count: m.count })[0] === m.to)
    const fresh = [...choices, ...legal.filter((m) => m.from === 'stock')].find((m) => !seen.has(JSON.stringify(applySteps(table, kind.steps(table, m, 1)!))))
    if (!fresh) break
    const after = applySteps(table, kind.steps(table, fresh, 1)!)
    seen.add(JSON.stringify(after))
    made.push({ table, move: fresh, after })
    table = after
  }
  return made
}

for (const kind of KINDS) {
  for (const leftHanded of [false, true]) {
    test(`${kind.name} by single clicks${leftHanded ? ', left-handed' : ''}`, async ({ page }) => {
      const errors = await open(page, kind, { oneClick: true, leftHanded, speed: 'none' })
      const made = clicks(kind, 25)
      expect(made.length).toBeGreaterThan(8)
      for (const { table, move, after } of made) {
        await still(page)
        const spot = move.from === 'stock' ? '[data-slot=stock]' : `[data-card="${table[move.from]!.at(-move.count)!.id}"]`
        const { x, y, width } = (await page.locator(spot).boundingBox())!
        await page.mouse.click(x + width / 2, y + 8)
        // Where cards are cleared away, a click sends only what has one partner. Otherwise the partner is clicked as well.
        if (kind.clears && move.from !== 'stock' && targetsOf(kind, kind.board, table, kind.legalMoves(table, 1), { pile: move.from, count: 1 }).length > 1) {
          const partner = (await page.locator(`[data-card="${table[move.to]!.at(-1)!.id}"]`).boundingBox())!
          await page.mouse.click(partner.x + width / 2, partner.y + 8)
        }
        for (const [pile, cards] of shown(after)) await expect(page.locator(`[data-card][data-pile=${pile}]`)).toHaveCount(cards.length)
      }
      // The right mouse button takes moves back.
      await page.mouse.click(640, 690 - 100, { button: 'right' })
      for (const [pile, cards] of shown(made.at(-1)!.table)) await expect(page.locator(`[data-card][data-pile=${pile}]`)).toHaveCount(cards.length)
      expect(errors).toEqual([])
    })
  }

  test(`${kind.name}: the left-handed table mirrors the top row`, async ({ page }) => {
    await open(page, kind, { leftHanded: true })
    await still(page)
    const at = async (pile: string) => (await page.locator(`[data-slot=${pile}]`).boundingBox())!.x
    const { upper } = handed(kind.board, true)
    const order = Object.keys(upper).toSorted((a, b) => upper[a]! - upper[b]!)
    const xs = []
    for (const pile of order) xs.push(await at(pile))
    expect(xs).toEqual(xs.toSorted((a, b) => a - b))
    if (upper.stock !== undefined) expect(await at('stock')).toBeGreaterThan(640)
  })
}

test('comfort settings are made in the menu, hold at once, and survive a reload', async ({ page }) => {
  await open(page, KINDS[0]!)
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Comfort' }).click()
  for (const name of ['One click', 'No motion', 'Left-handed', 'High', 'Shown']) await page.getByRole('button', { name, exact: true }).click()
  const holds = async () => {
    await expect(page.locator('html')).toHaveClass(/contrast/)
    await expect(page.locator('html')).toHaveClass(/still/)
    await expect(page.getByTestId('clock').first()).toHaveText(/^0:0\d · 0 moves$/)
  }
  await holds()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('button', { name: 'Comfort' })).toBeFocused()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.getByRole('button', { name: 'Step in' }).click()
  await holds()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('clock').first()).toContainText('1 moves')
  await expect(page.getByTestId('clock').first()).toContainText('0:02')
})

test('this deal can be started over', async ({ page }) => {
  await open(page, KINDS[0]!)
  for (let i = 0; i < 4; i++) await page.keyboard.press('Space')
  await expect(page.locator('[data-pile=waste]')).toHaveCount(4)
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Start this deal over' }).click()
  await expect(page.locator('[data-pile=waste]')).toHaveCount(0)
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+y')
  await expect(page.locator('[data-pile=waste]')).toHaveCount(4)
})

test('a screen reader hears what happens, and T reads the table', async ({ page }) => {
  await open(page, KINDS[0]!)
  const told = page.getByTestId('told')
  await expect(page.getByRole('application')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(told).toContainText('Drawn: ')
  await page.keyboard.press('Control+z')
  await expect(told).toContainText('Taken back')
  await page.keyboard.press('t')
  await expect(told).toContainText('Column 1: ')
  await expect(told).toContainText('6 face down')
})

test('the tutorial of Klondike is played by mouse', async ({ page }) => {
  const kind = KINDS[0]!
  await open(page, kind, { oneClick: true })
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'How to play' }).click()
  for (const [at, { table, moves }] of kind.lessons.entries()) {
    await expect(page.getByTestId('about')).toContainText(`${at + 1} of ${kind.lessons.length}`)
    let now = table
    for (const move of moves) {
      await still(page)
      const spot = move.from === 'stock' ? '[data-slot=stock]' : `[data-card="${now[move.from]!.at(-move.count)!.id}"]`
      const { x, y, width } = (await page.locator(spot).boundingBox())!
      await page.mouse.click(x + width / 2, y + 8)
      now = applySteps(now, kind.steps(now, move, 1)!)
    }
    await page.getByTestId('lesson').getByRole('button', { name: at === kind.lessons.length - 1 ? 'Play' : 'Next' }).click()
  }
  await expect(page.getByTestId('lesson')).toHaveCount(0)
})
