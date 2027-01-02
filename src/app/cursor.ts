import type { Move, Table } from '../engine/table'
import type { Game } from './game'
import type { Board, Kind } from './games/kind'
import { layOut } from './layout'

export type Direction = 'up' | 'down' | 'left' | 'right'

/** Where something can be done: the stock or an empty pile, with a count of 0, or the card from which `count` cards can be moved. */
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
const inUpperRow = (board: Board, pile: string) => !board.columns.includes(pile)
const same = (a: Place, b: Place) => a.pile === b.pile && a.count === b.count

/** The proportions of the table, whatever the window: the same press leads to the same place on every screen. */
const layouts = new WeakMap<Board, WeakMap<Table, ReturnType<typeof layOut>>>()
function pointOf(board: Board, table: Table, { pile, count }: Place): Point {
  let known = layouts.get(board)
  if (!known) layouts.set(board, (known = new WeakMap()))
  let layout = known.get(table)
  if (!layout) known.set(table, (layout = layOut(board, table, 1280, 720)))
  const card = count ? table[pile]!.at(-count) : undefined
  return (card && layout.cards.get(card.id)) ?? layout.piles[pile]!
}

const closest = <T>(things: readonly T[], distance: (thing: T) => number): T | undefined =>
  things.reduce<{ thing?: T; far: number }>((best, thing) => {
    const far = distance(thing)
    return far < best.far ? { thing, far } : best
  }, { far: Infinity }).thing

/** Every place where one of these legal moves begins. */
export function placesOf(moves: readonly Move[]): Place[] {
  const places: Place[] = []
  for (const { from, to, count } of moves) {
    const place = from === 'stock' || to === 'stock' ? STOCK : { pile: from, count }
    if (!places.some((p) => same(p, place))) places.push(place)
  }
  return places
}

/** Where the cards from this place may go, the most likely first. Among equals the nearest. */
export function targetsOf({ rank }: Kind, board: Board, table: Table, moves: readonly Move[], { pile, count }: Place): string[] {
  const x = (to: string) => pointOf(board, table, { pile: to, count: 0 }).x
  const far = (move: Move) => rank(table, move) * 10_000 + Math.abs(x(move.to) - x(pile))
  return moves
    .filter((m) => m.from === pile && m.count === count && m.to !== 'stock')
    .sort((a, b) => far(a) - far(b))
    .map((m) => m.to)
}

/** The next pile in a direction, around the edge if need be. */
function beside(board: Board, table: Table, piles: readonly string[], from: string, direction: 'left' | 'right'): string {
  const x = (pile: string) => pointOf(board, table, { pile, count: 0 }).x
  const sign = direction === 'right' ? 1 : -1
  const row = [...new Set(piles)].filter((pile) => pile !== from).sort((a, b) => sign * (x(a) - x(b)))
  return row.find((pile) => sign * (x(pile) - x(from)) > 0) ?? row[0] ?? from
}

/** Where cards have seats of their own there are no columns to go along, so the nearest place in that direction is next. */
function toward(board: Board, table: Table, places: readonly Place[], at: Place, direction: Direction): Place {
  const here = pointOf(board, table, at)
  const level = direction === 'left' || direction === 'right'
  const sign = direction === 'right' || direction === 'down' ? 1 : -1
  const others = places.filter((p) => !same(p, at)).map((place) => {
    const { x, y } = pointOf(board, table, place)
    const [along, across] = level ? [x - here.x, y - here.y] : [y - here.y, x - here.x]
    return { place, along: along * sign, across: Math.abs(across) }
  })
  const ahead = others.filter(({ along }) => along > 1)
  // To the sides it goes around the edge, so that every place can be reached.
  const from = ahead.length || !level ? ahead : others.map((o) => ({ ...o, along: o.along + 10_000 }))
  return closest(from, ({ along, across }) => along + 2 * across)?.place ?? at
}

/** One step from place to place. Without a place in that direction it stays. */
export function step(board: Board, table: Table, places: readonly Place[], at: Place, direction: Direction): Place {
  if (board.seats) return toward(board, table, places, at, direction)
  const here = pointOf(board, table, at)
  const upper = inUpperRow(board, at.pile)
  const row = places.filter((p) => inUpperRow(board, p.pile) === upper)
  if (direction === 'left' || direction === 'right') {
    const pile = beside(board, table, row.map((p) => p.pile), at.pile, direction)
    if (pile === at.pile) return at
    return closest(row.filter((p) => p.pile === pile), (p) => Math.abs(pointOf(board, table, p).y - here.y)) ?? at
  }
  const more = direction === 'up' ? 1 : -1
  const inPile = upper ? [] : row.filter((p) => p.pile === at.pile && (p.count - at.count) * more > 0)
  const next = closest(inPile, (p) => Math.abs(p.count - at.count))
  if (next) return next
  if (upper !== (direction === 'down')) return at
  // From row to row: first the nearest pile, then its card nearest to the edge we come over.
  const others = places.filter((p) => inUpperRow(board, p.pile) !== upper)
  return closest(others, (p) => {
    const { x, y } = pointOf(board, table, p)
    return Math.abs(x - here.x) * 1000 + Math.abs(y - here.y)
  }) ?? at
}

/** What arrow keys and controllers steer. It knows the game, but neither keys nor the screen. */
export class Cursor {
  state: CursorState = { visible: false, at: null, held: null }
  private readonly listeners = new Set<() => void>()
  private table: Table
  private kind: Kind
  /** The card under the cursor, which it follows, and where that was. */
  private card: number | undefined
  private last: Point | undefined

  constructor(private readonly game: Game) {
    this.table = game.state.session.table
    this.kind = game.kind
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
      this.last = pointOf(this.board, this.table, at)
    }
    for (const listener of this.listeners) listener()
  }

  private get board() {
    return this.game.board
  }
  /** Where the cursor waits when nothing can be done. */
  private get corner(): Place {
    return this.table.stock ? STOCK : { pile: this.board.columns[0]!, count: 0 }
  }
  private get places() {
    return placesOf(this.game.legalMoves())
  }

  /** Something changed on the table, by whomever. */
  private follow() {
    const { table } = this.game.state.session
    // In Vegas the rules change with the passes, but the table stays.
    if (this.kind.id !== this.game.kind.id) {
      // Another game has other places and other cards. The cursor begins anew.
      this.kind = this.game.kind
      this.table = table
      return this.set({ visible: false, at: null, held: null })
    }
    if (table === this.table) return
    this.table = table
    if (this.state.at) this.set({ held: null, at: this.nextPlace() })
  }

  /** Where the card is now, or else what is nearest to it. */
  private nextPlace(): Place {
    const { at } = this.state
    if (at && !at.count) return this.nearest(pointOf(this.board, this.table, this.corner), (p) => !p.count)
    for (const [pile, cards] of Object.entries(this.table)) {
      const i = cards.findIndex((c) => c.id === this.card)
      if (i < 0) continue
      const now = { pile, count: cards.length - i }
      // What was sent home is done with. Something new lies open where it came from.
      if (this.board.homes.includes(pile) && at && !this.board.homes.includes(at.pile)) break
      return this.nearest(pointOf(this.board, this.table, now), (p) => same(p, now))
    }
    return this.nearest(this.last!)
  }

  private nearest(point: Point, wanted: (place: Place) => boolean = () => false): Place {
    const { places } = this
    return places.find(wanted) ?? closest(places, (p) => {
      const { x, y } = pointOf(this.board, this.table, p)
      return Math.hypot(x - point.x, y - point.y)
    }) ?? this.corner
  }

  /** True if it was hidden. Then the press that called it has done its job. */
  private show(): boolean {
    if (this.state.visible) return false
    this.table = this.game.state.session.table
    const known = this.state.at && this.places.find((p) => same(p, this.state.at!))
    const first = this.places.find((p) => !inUpperRow(this.board, p.pile)) ?? this.nearest(pointOf(this.board, this.table, this.corner))
    this.set({ visible: true, held: null, at: known ?? first })
    return true
  }

  hide() {
    if (this.state.visible) this.set({ visible: false, held: null })
  }

  move(direction: Direction) {
    if (this.game.state.phase !== 'playing' || this.show()) return
    const { at, held } = this.state
    if (!held) return this.set({ at: step(this.board, this.table, this.places, at!, direction) })
    const { targets, to } = held
    if (this.board.seats) {
      // All targets in turn, from left to right.
      const point = (to: string) => pointOf(this.board, this.table, { pile: to, count: Math.min(this.table[to]!.length, at!.pile === to ? 2 : 1) })
      const row = targets.toSorted((a, b) => point(a).x - point(b).x || point(a).y - point(b).y)
      const by = direction === 'right' || direction === 'down' ? 1 : row.length - 1
      return this.set({ held: { targets, to: row[(row.indexOf(to) + by) % row.length]! } })
    }
    const rowOf = (upper: boolean) => targets.filter((t) => inUpperRow(this.board, t) === upper)
    let next = to
    if (direction === 'left' || direction === 'right') next = beside(this.board, this.table, targets, to, direction)
    else if (inUpperRow(this.board, to) === (direction === 'down')) next = rowOf(direction === 'up')[0] ?? to
    this.set({ held: { targets, to: next } })
  }

  /** Picks up and puts down; on the stock, draws. */
  press() {
    if (this.game.state.phase !== 'playing' || this.show()) return
    const { at, held } = this.state
    if (!at!.count) return void this.game.draw()
    if (held) return void this.game.move({ from: at!.pile, to: held.to, count: at!.count })
    const targets = targetsOf(this.game.kind, this.board, this.table, this.game.legalMoves(), at!)
    // Cleared alone, or onto the one pile there is: nothing to aim at.
    if (this.game.kind.clears && targets.length === 1 && this.board.homes.includes(targets[0]!)) {
      return void this.game.move({ from: at!.pile, to: targets[0]!, count: at!.count })
    }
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
