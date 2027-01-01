import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { PALETTE, sign } from '../art/art-deco/cards'
import type { Card, Move, Table as Cards } from '../engine/table'
import { COLUMNS, HOUSES } from '../rules/klondike/rules'
import { Back, Front } from './CardView'
import type { Game, GameState } from './game'
import { cardName, say, type Texts } from './languages'
import { layOut, type Layout, type Place } from './layout'
import { at, DEAL_TRAVEL, dealDelay, lightUp, settle, travel, turn } from './motion'

const DOUBLE = 350 // ms between two taps
const SLACK = 5 // px before a press becomes a drag

interface Held {
  readonly pointer: number
  readonly from: string
  readonly cards: readonly Card[]
  readonly startX: number
  readonly startY: number
  moving: boolean
}
interface Shown extends Place {
  readonly faceUp: boolean
}

const isFoundation = (pile: string) => (HOUSES as readonly string[]).includes(pile)

/** `delay`: how long a new deal waits, in milliseconds, until the doors show the table. */
export function Table({ game, state, t, delay }: { game: Game; state: GameState; t: Texts; delay: number }) {
  const { table } = state.session
  const box = useRef<HTMLDivElement>(null)
  const elements = useRef(new Map<number, HTMLElement>())
  const shown = useRef(new Map<number, Shown>())
  const lastDeal = useRef({ dealt: 0, width: 0, height: 0 })
  const held = useRef<Held | null>(null)
  const lastTap = useRef({ id: -1, time: 0 })
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [target, setTarget] = useState<string | null>(null)
  const layout = layOut(table, size.width, size.height)
  const hint = state.hint === 'none' ? null : state.hint
  const draws = hint && (hint.from === 'stock' || hint.to === 'stock')
  const hinted = hint && !draws ? table[hint.from]!.slice(-hint.count) : []
  const aim = target ?? (draws ? 'stock' : hint?.to)

  useLayoutEffect(() => {
    const measure = () => setSize({ width: box.current!.clientWidth, height: box.current!.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  // The state is always ahead; the cards on the page follow it from where they were last seen.
  useLayoutEffect(() => {
    if (!size.width) return
    const last = lastDeal.current
    const resized = last.width !== size.width || last.height !== size.height
    const fresh = state.dealt !== last.dealt
    lastDeal.current = { dealt: state.dealt, ...size }
    if (resized || fresh || [...layout.cards].some(([id, p]) => differs(shown.current.get(id), p))) settle(box.current!)
    const order = fresh ? dealOrder(state) : null
    for (const [pile, cards] of Object.entries(table)) {
      for (const card of cards) {
        if (held.current?.cards.some((c) => c.id === card.id)) continue
        const element = elements.current.get(card.id)!
        const place = layout.cards.get(card.id)!
        const before = shown.current.get(card.id)
        element.style.transform = at(place)
        element.style.zIndex = String(place.z)
        shown.current.set(card.id, { ...place, faceUp: card.faceUp })
        if (order) {
          const i = order.indexOf(card.id)
          if (i < 0) continue
          travel(element, { ...layout.piles.stock!, z: 0 }, { ...place, z: i }, delay + dealDelay(i), DEAL_TRAVEL)
          if (card.faceUp) turn(element, true, delay + dealDelay(i) + DEAL_TRAVEL / 2)
        } else if (before && !resized) {
          travel(element, before, place)
          if (before.faceUp !== card.faceUp) turn(element, card.faceUp)
          if (isFoundation(pile) && differs(before, place)) lightUp(element)
        }
      }
    }
  })

  const letGo = (drop: boolean) => {
    const hand = held.current
    if (!hand) return
    held.current = null
    setTarget(null)
    for (const card of hand.cards) elements.current.get(card.id)!.classList.remove('held')
    if (!hand.moving) return
    const to = drop ? targetOf(hand, layout, shown.current, game) : null
    if (to && game.move(to)) return
    for (const card of hand.cards) {
      const element = elements.current.get(card.id)!
      const place = layout.cards.get(card.id)!
      travel(element, shown.current.get(card.id)!, place)
      element.style.transform = at(place)
      element.style.zIndex = String(place.z)
      shown.current.set(card.id, { ...place, faceUp: card.faceUp })
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && letGo(false)
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  // A move by key or by auto-resolve takes the cards out of the hand.
  useLayoutEffect(() => letGo(false), [state.session])

  /** What lies under the pointer once everything has landed: a card in flight never blocks what is below it. */
  const press = (e: PointerEvent) => {
    if (e.button !== 0 || held.current) return
    const { left, top } = box.current!.getBoundingClientRect()
    const hit = pileAt(table, layout, e.clientX - left, e.clientY - top)
    if (!hit) return
    const { pile, card } = hit
    if (pile === 'stock') return void game.draw()
    if (!card) return
    const cards = table[pile]!.slice(table[pile]!.indexOf(card))
    const time = e.timeStamp
    const twice = lastTap.current.id === card.id && time - lastTap.current.time < DOUBLE
    lastTap.current = twice ? { id: -1, time: 0 } : { id: card.id, time }
    if (twice && cards.length === 1 && game.sendHome(pile)) return
    if (!canTake(pile, cards) || state.phase !== 'playing') return
    settle(box.current!)
    box.current!.setPointerCapture(e.pointerId)
    held.current = { pointer: e.pointerId, from: pile, cards, startX: e.clientX, startY: e.clientY, moving: false }
  }

  const drag = (e: PointerEvent) => {
    const hand = held.current
    if (!hand || e.pointerId !== hand.pointer) return
    const dx = e.clientX - hand.startX
    const dy = e.clientY - hand.startY
    if (!hand.moving && Math.hypot(dx, dy) < SLACK) return
    hand.moving = true
    lastTap.current = { id: -1, time: 0 }
    hand.cards.forEach((card, i) => {
      const element = elements.current.get(card.id)!
      const { x, y } = layout.cards.get(card.id)!
      const place = { x: x + dx, y: y + dy, z: 2000 + i }
      element.classList.add('held')
      element.style.transform = at(place)
      element.style.zIndex = String(place.z)
      shown.current.set(card.id, { ...place, faceUp: true })
    })
    setTarget(targetOf(hand, layout, shown.current, game)?.to ?? null)
  }

  const release = (drop: boolean) => (e: PointerEvent) => {
    if (held.current?.pointer === e.pointerId) letGo(drop)
  }

  const piles = Object.entries(layout.piles)
  const byId = Object.entries(table).flatMap(([pile, cards]) => cards.map((card, i) => ({ pile, card, top: i === cards.length - 1 })))
  byId.sort((a, b) => a.card.id - b.card.id)
  const side = { width: layout.cardWidth, height: layout.cardHeight }

  return (
    <div
      ref={box}
      className={`relative min-h-0 flex-1 touch-none ${state.lost || state.phase === 'over' ? 'lost' : ''}`}
      onPointerDown={press}
      onPointerMove={drag}
      onPointerUp={release(true)}
      onPointerCancel={release(false)}
      data-testid="table"
    >
      {piles.map(([pile, place]) => (
        <Slot key={pile} pile={pile} t={t} lit={aim === pile} empty={!table[pile]!.length} size={side} place={aim === pile ? litPlace(pile, table[pile]!, layout) : place} />
      ))}
      {byId.map(({ pile, card, top }) => (
        <div
          key={card.id}
          ref={(element) => {
            if (element) elements.current.set(card.id, element)
            return () => void elements.current.delete(card.id)
          }}
          className={`card ${card.faceUp && canTake(pile, top ? [card] : [card, card]) ? 'can-take' : ''} ${pile === 'stock' ? 'cursor-pointer' : ''} ${hinted.includes(card) ? 'hinted' : ''}`}
          style={side}
          data-card={card.id}
          data-pile={pile}
          role="img"
          aria-hidden={!card.faceUp}
          aria-label={card.faceUp ? cardName(t, card) : undefined}
        >
          <div className="card-shadow" />
          <div className="card-side" data-side="back" style={{ visibility: card.faceUp ? 'hidden' : 'visible' }}><Back /></div>
          <div className="card-side" data-side="front" style={{ visibility: card.faceUp ? 'visible' : 'hidden' }}>
            <Front house={card.house} value={card.value} />
          </div>
          <div className="card-side pointer-events-none bg-[#fff1cf] opacity-0" data-side="light" />
        </div>
      ))}
    </div>
  )
}

const differs = (a: Place | undefined, b: Place) => !a || a.x !== b.x || a.y !== b.y

function pileAt(table: Cards, layout: Layout, x: number, y: number): { pile: string; card?: Card } | null {
  const inside = (place: { x: number; y: number }) =>
    x >= place.x && x < place.x + layout.cardWidth && y >= place.y && y < place.y + layout.cardHeight
  for (const [pile, place] of Object.entries(layout.piles)) {
    const card = table[pile]!.findLast((c) => inside(layout.cards.get(c.id)!))
    if (card) return { pile, card }
    if (inside(place)) return { pile }
  }
  return null
}

/** Only the top card, except in a column, where a run may come along. Whether it may land is for the rules. */
const canTake = (pile: string, cards: readonly Card[]) =>
  pile !== 'stock' && cards.every((c) => c.faceUp) && (cards.length === 1 || (COLUMNS as readonly string[]).includes(pile))

/** Row by row, as cards are dealt by hand. */
function dealOrder({ session }: GameState): number[] {
  const order: number[] = []
  for (let row = 0; row < COLUMNS.length; row++)
    for (const column of COLUMNS) {
      const card = session.table[column]![row]
      if (card) order.push(card.id)
    }
  return order
}

/** Of all piles that may take the held cards, the one they cover most. Any foundation stands for the right one. */
function targetOf(hand: Held, layout: Layout, shown: Map<number, Shown>, game: Game): Move | null {
  const { cardWidth: w, cardHeight: h } = layout
  const { x, y } = shown.get(hand.cards[0]!.id)!
  const { table } = game.state.session
  const cover = (pile: string) => {
    const place = litPlace(pile, table[pile]!.filter((c) => !hand.cards.includes(c)), layout)
    return Math.max(0, w - Math.abs(x - place.x)) * Math.max(0, h - Math.abs(y - place.y))
  }
  let best: Move | null = null
  let most = 0
  for (const pile of Object.keys(layout.piles)) {
    const move = { from: hand.from, to: pile, count: hand.cards.length }
    if (!game.steps(move)) continue
    const covered = isFoundation(pile) ? Math.max(...HOUSES.map(cover)) : cover(pile)
    if (covered > most) [best, most] = [move, covered]
  }
  return best
}

/** Where the top card of a pile lies, or the empty place. */
function litPlace(pile: string, cards: readonly Card[], layout: Layout) {
  const top = cards.at(-1)
  const { x, y } = (top && layout.cards.get(top.id)) ?? layout.piles[pile]!
  return { x, y }
}

interface SlotProps {
  pile: string
  t: Texts
  lit: boolean
  empty: boolean
  size: { width: number; height: number }
  place: { x: number; y: number }
}

function Slot({ pile, t, lit, empty, size, place }: SlotProps) {
  const house = HOUSES.find((h) => h === pile)
  const column = (COLUMNS as readonly string[]).indexOf(pile) + 1
  const label = house
    ? say(t.foundation, { house: t.houses[house] })
    : column ? say(t.column, { n: column }) : pile === 'stock' ? t.stock : t.waste
  return (
    <div
      className={`absolute left-0 top-0 rounded-[5%/3.4%] border-2 ${lit ? 'border-petrol shadow-[0_0_0_5px_#96e6da]' : 'border-bronze/70'} ${pile === 'stock' ? 'cursor-pointer' : ''}`}
      style={{ ...size, transform: at(place), zIndex: lit ? 900 : 0, background: 'none', pointerEvents: lit ? 'none' : 'auto' }}
      role="group"
      aria-label={label}
      data-slot={pile}
    >
      {(!lit || empty) && (
        <svg viewBox="0 0 200 300" className="size-full" aria-hidden="true">
          {house && <path d={sign(house, 100, 150, 46)} fill="none" stroke={PALETTE[house].tone} strokeWidth="2.5" />}
          {pile === 'stock' && <path d="M62 150a38 38 0 1 1 12 27M74 177l-14-2m14 2l2-15" fill="none" stroke="#7a4a35" strokeWidth="5" />}
        </svg>
      )}
    </div>
  )
}
