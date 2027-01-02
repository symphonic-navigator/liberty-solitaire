import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { PALETTE, sign, type TowerPart } from '../art/art-deco/cards'
import type { Card, House, Move, Table as Cards } from '../engine/table'
import { Back, Front } from './CardView'
import { targetsOf, type CursorState } from './cursor'
import { passNow, type Game, type GameState } from './game'
import { kindOf } from './games'
import type { Board } from './games/kind'
import { cardName, say, type Texts } from './languages'
import { pileName } from './tell'
import { layOut, type Layout, type Place } from './layout'
import { meant } from './reach'
import { at, calm, dealDelay, dealTravel, lightUp, settle, travel, turn } from './motion'
import type { Cue } from './sound/cues'
import type { Sounds } from './sound/player'
import { Tower } from './Towers'
import type { View } from './view'

const DOUBLE = 350 // ms between two taps
const SLACK = 5 // px before a press becomes a drag
const FINGER_SLACK = 9 // and for a finger, which never lies quite still
const FINGER_AGAIN = 24 // px: as near as the second tap of a double tap lands to the first
const LIFT = 44 // px: how far a card floats above the finger that drags it

interface Held {
  readonly pointer: number
  readonly from: string
  readonly cards: readonly Card[]
  readonly startX: number
  readonly startY: number
  readonly finger: boolean
  readonly time: number
  moving: boolean
}
interface Shown extends Place {
  readonly faceUp: boolean
}

/** `delay`: how long a new deal waits, in milliseconds, until the doors show the table. */
export function Table({ game, state, cursor, sounds, t, delay, view }: { game: Game; state: GameState; cursor: CursorState; sounds: Sounds; t: Texts; delay: number; view: View }) {
  const { table } = state.session
  const kind = kindOf(state.game)
  const spent = state.vegas && !state.lesson && passNow(state).n === passNow(state).all
  const { board } = game
  const box = useRef<HTMLDivElement>(null)
  const elements = useRef(new Map<number, HTMLElement>())
  const shown = useRef(new Map<number, Shown>())
  const lastDeal = useRef({ dealt: 0, width: 0, height: 0 })
  const held = useRef<Held | null>(null)
  /** Where one tap is enough: the one that has just begun. */
  const tapped = useRef<{ pointer: number; pile: string; card: Card; x: number; y: number } | null>(null)
  const lastTap = useRef({ id: -1, time: 0 })
  /** The last one that moved something, where one click is enough. */
  const lastClick = useRef({ x: 0, y: 0, time: -DOUBLE })
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [target, setTarget] = useState<string | null>(null)
  /** Where cards are cleared away: the one chosen by a click, which waits for its partner. */
  const [chosen, setChosen] = useState<string | null>(null)
  const [lifting, setLifting] = useState<readonly { id: number; parts: readonly TowerPart[]; place: { x: number; y: number } }[]>([])
  const lastSession = useRef(state.session)
  const layout = layOut(board, table, size.width, size.height, view)
  const hint = state.hint === 'none' ? null : state.hint
  const draws = hint && (hint.from === 'stock' || hint.to === 'stock')
  const hinted = hint && !draws ? table[hint.from]!.slice(-hint.count) : []
  const spot = cursor.visible && state.phase === 'playing' ? cursor.at : null
  const hand = spot && cursor.held
  const grasped = hand ? spot.pile : (held.current?.from ?? chosen ?? hint?.from)
  const open = hand ? hand.targets : chosen ? game.legalMoves().filter((m) => m.from === chosen).map((m) => m.to) : []
  const aim = target ?? hand?.to ?? (draws ? 'stock' : hint?.to)
  const under = spot?.count ? table[spot.pile]!.slice(-spot.count) : []
  const places = hand ? hover(board, under, hand.to, table, layout, size.height) : layout.cards

  useLayoutEffect(() => {
    const measure = () => setSize({ width: box.current!.clientWidth, height: box.current!.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  // The browser shall see no gesture of its own in what a finger does here: after a quick drag it would take the next tap
  // on a button for the end of a swipe, and a long press would bring up a magnifier. React can't add such a listener.
  useEffect(() => {
    const table = box.current!
    const mine = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    table.addEventListener('touchstart', mine, { passive: false })
    return () => table.removeEventListener('touchstart', mine)
  }, [])

  // The state is always ahead; the cards on the page follow it from where they were last seen.
  useLayoutEffect(() => {
    if (!size.width) return
    const last = lastDeal.current
    const resized = last.width !== size.width || last.height !== size.height
    const fresh = state.dealt !== last.dealt
    lastDeal.current = { dealt: state.dealt, ...size }
    if (resized || fresh || [...places].some(([id, p]) => differs(shown.current.get(id), p))) settle(box.current!)
    const before = lastSession.current
    lastSession.current = state.session
    const cleared = kind.board.liftsOff && !fresh && !calm() && state.session.at > before.at ? clearedBy(state.session, before.table) : null
    if (cleared) {
      const from = shown.current.get(cleared.ground)!
      setLifting((all) => [...all, { id: performance.now(), parts: cleared.parts, place: { x: from.x, y: from.y } }])
    }
    const order = fresh ? dealOrder(board, table) : null
    if (order) sounds.play(dealSounds(order.length, delay))
    for (const [pile, cards] of Object.entries(table)) {
      if (!layout.piles[pile]) continue
      for (const card of cards) {
        if (held.current?.cards.some((c) => c.id === card.id)) continue
        const element = elements.current.get(card.id)!
        const place = places.get(card.id)!
        const before = shown.current.get(card.id)
        element.style.transform = at(place)
        element.style.zIndex = String(place.z)
        shown.current.set(card.id, { ...place, faceUp: card.faceUp })
        if (order) {
          const i = order.indexOf(card.id)
          if (i < 0) continue
          travel(element, { ...source(layout, size.width), z: 0 }, { ...place, z: i }, delay + dealDelay(i), dealTravel())
          if (card.faceUp) turn(element, true, delay + dealDelay(i) + dealTravel() / 2)
        } else if (before && !resized) {
          travel(element, before, place)
          if (before.faceUp !== card.faceUp) turn(element, card.faceUp)
          if (board.homes.includes(pile) && places === layout.cards && differs(before, place)) lightUp(element)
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
    if (!hand.moving) return drop ? tap(hand) : undefined
    const to = drop ? targetOf(hand, layout, shown.current, game) : null
    if (to && game.move(to)) return
    sounds.play([{ sound: 'put', gain: 0.6 }])
    for (const card of hand.cards) {
      const element = elements.current.get(card.id)!
      const place = layout.cards.get(card.id)!
      travel(element, shown.current.get(card.id)!, place)
      element.style.transform = at(place)
      element.style.zIndex = String(place.z)
      shown.current.set(card.id, { ...place, faceUp: card.faceUp })
    }
  }

  /** Does at once what leaves no choice. Otherwise the card is chosen, and the next one clicked is its partner. */
  const tap = ({ from: pile, startX: x, startY: y, time }: Held) => {
    if (!kind.clears) return
    const go = (move: Move) => {
      const done = game.move(move)
      if (done) lastClick.current = { x, y, time }
      return done
    }
    const moves = game.legalMoves().filter((m) => m.from === pile && m.to !== 'stock')
    if (chosen === pile) return setChosen(null)
    if (chosen && moves.some((m) => m.to === chosen) && go({ from: chosen, to: pile, count: 1 })) return
    // One partner goes at once only for those who have asked for it: whoever taps both would hit the card beneath with the second tap.
    if (moves.length === 1 && (state.settings.oneClick || board.homes.includes(moves[0]!.to))) return void go(moves[0]!)
    if (moves.length) sounds.play([{ sound: 'pick' }])
    setChosen(moves.length ? pile : null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !(held.current || chosen)) return
      e.preventDefault() // This press has done its job and opens no menu.
      setChosen(null)
      letGo(false)
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  })
  // A phone was turned, or the window changed: the finger is somewhere else on the table now.
  useLayoutEffect(() => letGo(false), [size])
  // A move by key or by auto-resolve takes the cards out of the hand.
  useLayoutEffect(() => {
    letGo(false)
    setChosen(null)
  }, [state.session, cursor.visible])

  /** What lies under the pointer once everything has landed: a card in flight never blocks what is below it. */
  const press = (e: PointerEvent) => {
    if (e.button === 2 && e.pointerType === 'mouse' && !held.current) return game.undo()
    if (e.button !== 0 || held.current) return
    const { left, top } = box.current!.getBoundingClientRect()
    const hit = pileAt(table, layout, view, e.clientX - left, e.clientY - top)
    if (!hit) return setChosen(null)
    const { pile, card } = hit
    if (pile === 'stock') {
      lastClick.current.time = -DOUBLE
      return void game.draw()
    }
    if (!card) return setChosen(null)
    const cards = table[pile]!.slice(table[pile]!.indexOf(card))
    // The card right beneath the top of the waste has no partner but that one.
    if (kind.clears && cards.length === 2 && game.move({ from: pile, to: pile, count: 1 })) return setChosen(null)
    const time = e.timeStamp
    const finger = e.pointerType === 'touch'
    // A finger covers a small card while it drags, so on a touch screen one tap is where everybody starts.
    const oneClick = !kind.clears && (state.settings.oneClick ?? finger)
    if (oneClick || kind.clears) {
      // The second half of a double click would move what the first one has set free.
      const { x, y, time: before } = lastClick.current
      if (time - before < DOUBLE && Math.hypot(e.clientX - x, e.clientY - y) < (finger ? FINGER_AGAIN : SLACK)) return
      if (oneClick) tapped.current = { pointer: e.pointerId, pile, card, x: e.clientX, y: e.clientY }
    }
    const twice = lastTap.current.id === card.id && time - lastTap.current.time < DOUBLE
    lastTap.current = twice ? { id: -1, time: 0 } : { id: card.id, time }
    if (twice && !oneClick && game.quickMove(pile, cards.length)) return
    if (!kind.canTake(table, pile, cards.length) || state.phase !== 'playing') return setChosen(null)
    settle(box.current!)
    sounds.stopDealing()
    box.current!.setPointerCapture(e.pointerId)
    held.current = { pointer: e.pointerId, from: pile, cards, startX: e.clientX, startY: e.clientY, finger, time, moving: false }
  }

  const drag = (e: PointerEvent) => {
    const hand = held.current
    if (!hand || e.pointerId !== hand.pointer) return
    const dx = e.clientX - hand.startX
    const far = Math.hypot(dx, e.clientY - hand.startY)
    if (!hand.moving && far < (hand.finger ? FINGER_SLACK : SLACK)) return
    // It rises as the finger sets off, so that it doesn't jump.
    const dy = e.clientY - hand.startY - (hand.finger ? Math.min(LIFT, far) : 0)
    if (!hand.moving) sounds.play([{ sound: 'pick' }])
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
    const hand = held.current
    const tap = tapped.current
    if (hand?.pointer === e.pointerId) letGo(drop)
    if (tap?.pointer !== e.pointerId) return
    tapped.current = null
    const finger = e.pointerType === 'touch'
    const moved = hand ? hand.moving : Math.hypot(e.clientX - tap.x, e.clientY - tap.y) >= (finger ? FINGER_SLACK : SLACK)
    // From a foundation a card comes back only by dragging: a stray click should not tear down a tower.
    if (!drop || moved || state.phase !== 'playing' || board.homes.includes(tap.pile)) return
    const pile = table[tap.pile]!
    const cards = !finger ? [tap.card] : board.columns.includes(tap.pile) ? meant(pile, layout, tap.y - box.current!.getBoundingClientRect().top) : pile.slice(-1)
    for (const card of cards) {
      const count = pile.length - pile.indexOf(card)
      if (!kind.canTake(table, tap.pile, count)) continue
      const [to] = targetsOf(kind, board, table, game.legalMoves(), { pile: tap.pile, count })
      if (!to || !game.move({ from: tap.pile, to, count })) continue
      lastClick.current = { x: e.clientX, y: e.clientY, time: e.timeStamp }
      return
    }
  }

  const first = under[0] && places.get(under[0].id)
  const frame = spot && { ...(first ?? layout.piles.stock!), long: first ? places.get(under.at(-1)!.id)!.y - first.y : 0 }
  const words = spot && [under[0] && cardName(t, under[0]), pileName(t, board, hand ? hand.to : spot.pile)].filter(Boolean).join(', ')
  const piles = Object.entries(layout.piles)
  const turnsLeft = state.lesson ? 0 : kind.turnsLeft?.(table)
  // A cleared peak leaves its tower standing until all of them lift off.
  const pads = board.pads && board.pads.length > 1 && !state.lesson ? board.pads : []
  const standing = pads.flatMap((pad, i) => (table[pad]!.length ? [] : [{ pad, house: kind.towers(table)[i]! }]))
  // A pile without a place on the table only counts something.
  const byId = Object.entries(table).filter(([pile]) => layout.piles[pile]).flatMap(([pile, cards]) => cards.map((card, i) => ({ pile, card, count: cards.length - i })))
  byId.sort((a, b) => a.card.id - b.card.id)
  const side = { width: layout.cardWidth, height: layout.cardHeight }

  return (
    <div
      ref={box}
      className={`relative min-h-0 flex-1 touch-none outline-none! ${state.lost || state.phase === 'over' ? 'lost' : ''}`}
      onPointerDown={press}
      onPointerMove={drag}
      onPointerUp={release(true)}
      onPointerCancel={release(false)}
      onContextMenu={(e) => e.preventDefault()}
      // So that a screen reader leaves the keys to the game while the table has the focus.
      role="application"
      aria-label={kind.name}
      tabIndex={-1}
      data-testid="table"
    >
      {piles.map(([pile, place]) => (
        <Slot key={pile} pile={pile} name={pileName(t, board, pile)} stock={pile !== 'stock' || board.stockBy || turnsLeft === 0 ? null : spent ? 'spent' : 'turns'} lit={aim === pile} open={open.includes(pile)} empty={!table[pile]!.length} seat={!!board.seats && board.columns.includes(pile)} size={side} place={aim === pile || open.includes(pile) ? litPlace(pile, targetCards(table, pile, grasped), layout) : place} />
      ))}
      {byId.map(({ pile, card, count }) => (
        <div
          key={card.id}
          ref={(element) => {
            if (element) elements.current.set(card.id, element)
            return () => void elements.current.delete(card.id)
          }}
          className={`card ${pile === chosen ? 'chosen-card' : ''} ${card.faceUp && kind.canTake(table, pile, count) ? 'can-take' : ''} ${pile === 'stock' ? 'cursor-pointer' : ''} ${hinted.includes(card) ? 'hinted' : ''} ${hand && under.includes(card) ? 'held' : ''}`}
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
            <Front house={card.house} value={card.value} header={layout.header} numbers={board.numbers} />
          </div>
          <div className="card-side pointer-events-none bg-[#fff1cf] opacity-0" data-side="light" />
        </div>
      ))}
      {size.width > 0 && standing.map(({ house, pad }) => <Tower key={pad} parts={[{ house, floors: 13 }]} size={side} place={{ x: layout.piles[pad]!.x, y: layout.piles[pad]!.y }} />)}
      {lifting.map(({ id, parts, place }) => (
        <Tower key={id} parts={parts} size={side} place={place} onGone={() => setLifting((all) => all.filter((tower) => tower.id !== id))} />
      ))}
      {!!turnsLeft && layout.piles.stock && (
        <p className="pointer-events-none absolute top-0 left-0 z-800 rounded-full border border-gold bg-night px-2 pt-0.5 text-sm/5 text-gold" style={{ transform: at({ x: layout.piles.stock.x + side.width * 0.1, y: layout.piles.stock.y + side.height - 30 }) }} title={say(t.turnsLeft, { n: turnsLeft })} data-testid="turns-left">
          <span aria-hidden="true">↻ {turnsLeft}</span><span className="sr-only">{say(t.turnsLeft, { n: turnsLeft })}</span>
        </p>
      )}
      {frame && size.width > 0 && (
        <div
          className="cursor"
          style={{ width: side.width, height: side.height + frame.long, transform: at(frame) }}
          data-testid="cursor" data-pile={spot.pile} data-count={spot.count} data-to={hand?.to}
        />
      )}
      <p className="sr-only" role="status">{words && (hand ? `${t.putDown}: ${words}` : words)}</p>
    </div>
  )
}

/** Cards in the hand lie a little askew over their goal, so that what is below can still be read. */
function hover(board: Board, cards: readonly Card[], to: string, table: Cards, layout: Layout, height: number): ReadonlyMap<number, Place> {
  const goal = litPlace(to, table[to]!.filter((card) => !cards.includes(card)), layout)
  const onColumn = board.columns.includes(to) && table[to]!.length > 0
  const home = cards.map((c) => layout.cards.get(c.id)!)
  const long = home.at(-1)!.y - home[0]!.y
  const x = goal.x + layout.cardWidth * 0.1
  const y = Math.min(goal.y + layout.cardWidth * (onColumn ? 0.36 : 0.1), height - layout.cardHeight - long)
  const places = new Map(layout.cards)
  cards.forEach((card, i) => places.set(card.id, { x, y: y + home[i]!.y - home[0]!.y, z: 2000 + i }))
  return places
}

const isHouse = (pile: string): pile is House => pile in PALETTE && pile !== 'back'

/** The cards of a pile as somebody sees them who holds its top card: then it stands for the one beneath. */
const targetCards = (table: Cards, pile: string, from: string | undefined) => (pile === from ? table[pile]!.slice(0, -1) : table[pile]!)

/** What the last move cleared, as one tower, and the card on whose place it stands. The higher card is the ground. */
function clearedBy({ table, played, at }: GameState['session'], before: Cards): { parts: TowerPart[]; ground: number } | null {
  const { move, steps } = played[at - 1]!
  const count = steps.reduce((sum, step) => sum + (step.kind === 'move' && step.to === 'gone' ? step.count : 0), 0)
  if (!count) return null
  const cards = table.gone!.slice(-count).sort((a, b) => b.value - a.value)
  const goal = move.to === 'gone' ? cards[0]! : before[move.to]?.at(-1) ?? cards[0]!
  return { parts: cards.map(({ house, value }) => ({ house, floors: value })), ground: goal.id }
}

/** Where the cards come from when they are dealt: the stock, or from above the table where there is none. */
const source = ({ piles, cardWidth, cardHeight }: Layout, width: number) => piles.stock ?? { x: (width - cardWidth) / 2, y: -cardHeight }

const differs = (a: Place | undefined, b: Place) => !a || a.x !== b.x || a.y !== b.y

function pileAt(table: Cards, layout: Layout, view: View, x: number, y: number): { pile: string; card?: Card } | null {
  // On a phone the gaps belong to their neighbours.
  const beside = view === 'table' ? 0 : layout.gap / 2
  const inside = (place: { x: number; y: number }) =>
    x >= place.x - beside && x < place.x + layout.cardWidth + beside && y >= place.y && y < place.y + layout.cardHeight
  let empty: string | null = null
  // Cards of a pyramid overlap, so what lies on top counts.
  let hit: { pile: string; card: Card } | null = null
  for (const [pile, place] of Object.entries(layout.piles)) {
    const card = table[pile]!.findLast((c) => inside(layout.cards.get(c.id)!))
    if (card && (!hit || layout.cards.get(card.id)!.z > layout.cards.get(hit.card.id)!.z)) hit = { pile, card }
    else if (!card && !empty && inside(place)) empty = pile
  }
  return hit ?? (empty ? { pile: empty } : null)
}

/** One tick for each card that comes down. Without motion they are all there at once. */
const dealSounds = (cards: number, delay: number): Cue[] =>
  calm() ? [{ sound: 'riffle' }] : Array.from({ length: cards }, (_, i) => ({
    sound: 'deal', at: (delay + dealDelay(i) + dealTravel() / 3) / 1000, gain: 0.7 + 0.06 * ((i * 7) % 5),
  }))

/** Row by row, as cards are dealt by hand. */
function dealOrder({ columns }: Board, table: Cards): number[] {
  const longest = Math.max(...columns.map((column) => table[column]!.length))
  return Array.from({ length: longest }, (_, row) => columns.flatMap((column) => table[column]![row]?.id ?? [])).flat()
}

/** Of all piles that may take the held cards, the one they cover most. Any foundation stands for the right one. */
function targetOf(hand: Held, layout: Layout, shown: Map<number, Shown>, game: Game): Move | null {
  const { cardWidth: w, cardHeight: h } = layout
  const { x, y } = shown.get(hand.cards[0]!.id)!
  const { table } = game.state.session
  const { homes } = game.board
  const cover = (pile: string) => {
    const place = litPlace(pile, table[pile]!.filter((c) => !hand.cards.includes(c)), layout)
    return Math.max(0, w - Math.abs(x - place.x)) * Math.max(0, h - Math.abs(y - place.y))
  }
  let best: Move | null = null
  let most = 0
  for (const pile of Object.keys(layout.piles)) {
    const move = { from: hand.from, to: pile, count: hand.cards.length }
    if (!game.steps(move)) continue
    const covered = homes.includes(pile) ? Math.max(...homes.map(cover)) : cover(pile)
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
  name: string
  /** A stock that can be turned over and used again, or, in Vegas, one that can't any more. */
  stock: 'turns' | 'spent' | null
  lit: boolean
  /** The held card may go here as well. */
  open: boolean
  empty: boolean
  /** A place in a pyramid. Once it is empty, nothing can lie there any more. */
  seat: boolean
  size: { width: number; height: number }
  place: { x: number; y: number }
}

function Slot({ pile, name, stock, lit, open, empty, seat, size, place }: SlotProps) {
  const house = isHouse(pile) ? pile : undefined
  const marked = lit || open
  return (
    <div
      className={`absolute left-0 top-0 rounded-[5%/3.4%] border-2 ${lit ? 'border-petrol shadow-[0_0_0_5px_#96e6da]' : open ? 'border-petrol/70 shadow-[0_0_12px_2px_#96e6da88]' : seat ? 'border-transparent' : 'border-bronze/70'} ${pile === 'stock' ? 'cursor-pointer' : ''}`}
      style={{ ...size, transform: at(place), zIndex: marked ? 900 : 0, background: 'none', pointerEvents: marked ? 'none' : 'auto' }}
      role="group"
      aria-label={name}
      data-slot={pile}
    >
      {(!marked || empty) && (
        <svg viewBox="0 0 200 300" className="size-full" aria-hidden="true">
          {house && <path d={sign(house, 100, 150, 46)} fill="none" stroke={PALETTE[house].tone} strokeWidth="2.5" />}
          {stock === 'spent' && <path d="M62 150a38 38 0 1 0 76 0a38 38 0 1 0-76 0M73 177l54-54" fill="none" stroke="#7a4a35" strokeWidth="5" data-testid="spent" />}
          {stock === 'turns' && <path d="M62 150a38 38 0 1 1 12 27M74 177l-14-2m14 2l2-15" fill="none" stroke="#7a4a35" strokeWidth="5" />}
        </svg>
      )}
    </div>
  )
}
