import type { Table } from '../engine/table'
import { HOUSES, klondike, type KlondikeOptions } from '../rules/klondike/rules'
import type { Game } from './game'
import { layOut } from './layout'

export type Direction = 'up' | 'down' | 'left' | 'right'

/** Where something can be done: the stock, with a count of 0, or the card from which `count` cards can be moved. */
export interface Place {
  readonly pile: string
  readonly count: number
}
export interface CursorState {
  readonly visible: boolean
  readonly at: Place | null
  /** The cards from `at` on are in the hand, over one of their targets. */
  readonly held: { readonly targets: readonly string[]; readonly to: string } | null
}

interface Point { readonly x: number; readonly y: number }

const STOCK: Place = { pile: 'stock', count: 0 }
const isHouse = (pile: string) => (HOUSES as readonly string[]).includes(pile)
const inUpperRow = (pile: string) => pile === 'stock' || pile === 'waste' || isHouse(pile)
const same = (a: Place, b: Place) => a.pile === b.pile && a.count === b.count

/** The proportions of the table, whatever the window: the same press leads to the same place on every screen. */
const layouts = new WeakMap<Table, ReturnType<typeof layOut>>()
function pointOf(table: Table, { pile, count }: Place): Point {
  let layout = layouts.get(table)
  if (!layout) layouts.set(table, (layout = layOut(table, 1280, 720)))
  const card = count ? table[pile]!.at(-count) : undefined
  return (card && layout.cards.get(card.id)) ?? layout.piles[pile]!
}

const closest = <T>(things: readonly T[], distance: (thing: T) => number): T | undefined =>
  things.reduce<{ thing?: T; far: number }>((best, thing) => {
    const far = distance(thing)
    return far < best.far ? { thing, far } : best
  }, { far: Infinity }).thing

/** Every place where a legal move begins. */
export function placesOf(table: Table, options: KlondikeOptions): Place[] {
  const places: Place[] = []
  for (const { from, to, count } of klondike.legalMoves(table, options)) {
    const place = from === 'stock' || to === 'stock' ? STOCK : { pile: from, count }
    if (!places.some((p) => same(p, place))) places.push(place)
  }
  return places
}

/** Where the cards from this place may go, the most likely first: the foundation, then the columns by distance. */
export function targetsOf(table: Table, { pile, count }: Place, options: KlondikeOptions): string[] {
  const x = (to: string) => pointOf(table, { pile: to, count: 0 }).x
  const far = (to: string) => (isHouse(to) ? -1 : Math.abs(x(to) - x(pile)))
  return klondike.legalMoves(table, options)
    .filter((m) => m.from === pile && m.count === count && m.to !== 'stock')
    .map((m) => m.to)
    .sort((a, b) => far(a) - far(b))
}

/** The next pile in a direction, around the edge if need be. */
function beside(table: Table, piles: readonly string[], from: string, direction: 'left' | 'right'): string {
  const x = (pile: string) => pointOf(table, { pile, count: 0 }).x
  const sign = direction === 'right' ? 1 : -1
  const row = [...new Set(piles)].filter((pile) => pile !== from).sort((a, b) => sign * (x(a) - x(b)))
  return row.find((pile) => sign * (x(pile) - x(from)) > 0) ?? row[0] ?? from
}

/** One step from place to place. Without a place in that direction it stays. */
export function step(table: Table, places: readonly Place[], at: Place, direction: Direction): Place {
  const here = pointOf(table, at)
  const upper = inUpperRow(at.pile)
  const row = places.filter((p) => inUpperRow(p.pile) === upper)
  if (direction === 'left' || direction === 'right') {
    const pile = beside(table, row.map((p) => p.pile), at.pile, direction)
    if (pile === at.pile) return at
    return closest(row.filter((p) => p.pile === pile), (p) => Math.abs(pointOf(table, p).y - here.y)) ?? at
  }
  const more = direction === 'up' ? 1 : -1
  const inPile = upper ? [] : row.filter((p) => p.pile === at.pile && (p.count - at.count) * more > 0)
  const next = closest(inPile, (p) => Math.abs(p.count - at.count))
  if (next) return next
  if (upper !== (direction === 'down')) return at
  // From row to row: first the nearest pile, then its card nearest to the edge we come over.
  const others = places.filter((p) => inUpperRow(p.pile) !== upper)
  return closest(others, (p) => {
    const { x, y } = pointOf(table, p)
    return Math.abs(x - here.x) * 1000 + Math.abs(y - here.y)
  }) ?? at
}

/** What arrow keys and controllers steer. It knows the game, but neither keys nor the screen. */
export class Cursor {
  state: CursorState = { visible: false, at: null, held: null }
  private readonly listeners = new Set<() => void>()
  private table: Table
  /** The card under the cursor, which it follows, and where that was. */
  private card: number | undefined
  private last: Point | undefined

  constructor(private readonly game: Game) {
    this.table = game.state.session.table
    game.subscribe(() => this.follow())
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  getState = () => this.state

  private set(change: Partial<CursorState>) {
    this.state = { ...this.state, ...change }
    const { at } = this.state
    if (at) {
      this.card = at.count ? this.table[at.pile]!.at(-at.count)?.id : undefined
      this.last = pointOf(this.table, at)
    }
    for (const listener of this.listeners) listener()
  }

  private get options() {
    return { draw: this.game.state.draw }
  }
  private get places() {
    return placesOf(this.table, this.options)
  }

  /** Something changed on the table, by whomever. */
  private follow() {
    const { table } = this.game.state.session
    if (table === this.table) return
    this.table = table
    if (this.state.at) this.set({ held: null, at: this.nextPlace() })
  }

  /** Where the card is now, or else what is nearest to it. */
  private nextPlace(): Place {
    const { at } = this.state
    if (at && !at.count) return this.nearest(pointOf(this.table, STOCK), (p) => !p.count)
    for (const [pile, cards] of Object.entries(this.table)) {
      const i = cards.findIndex((c) => c.id === this.card)
      if (i < 0) continue
      const now = { pile, count: cards.length - i }
      // What was sent home is done with. Something new lies open where it came from.
      if (isHouse(pile) && at && !isHouse(at.pile)) break
      return this.nearest(pointOf(this.table, now), (p) => same(p, now))
    }
    return this.nearest(this.last!)
  }

  private nearest(point: Point, wanted: (place: Place) => boolean = () => false): Place {
    const { places } = this
    return places.find(wanted) ?? closest(places, (p) => {
      const { x, y } = pointOf(this.table, p)
      return Math.hypot(x - point.x, y - point.y)
    }) ?? STOCK
  }

  /** True if it was hidden. Then the press that called it has done its job. */
  private show(): boolean {
    if (this.state.visible) return false
    this.table = this.game.state.session.table
    const known = this.state.at && this.places.find((p) => same(p, this.state.at!))
    const first = this.places.find((p) => !inUpperRow(p.pile)) ?? this.nearest(pointOf(this.table, STOCK))
    this.set({ visible: true, held: null, at: known ?? first })
    return true
  }

  hide() {
    if (this.state.visible) this.set({ visible: false, held: null })
  }

  move(direction: Direction) {
    if (this.game.state.phase !== 'playing' || this.show()) return
    const { at, held } = this.state
    if (!held) return this.set({ at: step(this.table, this.places, at!, direction) })
    const { targets, to } = held
    const rowOf = (upper: boolean) => targets.filter((t) => inUpperRow(t) === upper)
    let next = to
    if (direction === 'left' || direction === 'right') next = beside(this.table, targets, to, direction)
    else if (inUpperRow(to) === (direction === 'down')) next = rowOf(direction === 'up')[0] ?? to
    this.set({ held: { targets, to: next } })
  }

  /** Picks up and puts down; on the stock, draws. */
  press() {
    if (this.game.state.phase !== 'playing' || this.show()) return
    const { at, held } = this.state
    if (!at!.count) return void this.game.draw()
    if (held) return void this.game.move({ from: at!.pile, to: held.to, count: at!.count })
    const targets = targetsOf(this.table, at!, this.options)
    if (targets.length) this.set({ held: { targets, to: targets[0]! } })
  }

  /** Puts the held cards back. False if there are none. */
  back(): boolean {
    if (!this.state.held) return false
    this.set({ held: null })
    return true
  }

  /** Draws from anywhere, and goes to the drawn card if it can be played. */
  draw() {
    if (!this.game.draw() || !this.state.visible) return
    const drawn = this.places.find((p) => p.pile === 'waste')
    if (drawn) this.set({ at: drawn })
  }
}
