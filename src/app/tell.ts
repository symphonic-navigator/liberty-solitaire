// What a screen reader says about the table. Pure words: who speaks them is not known here.
import type { Card, House, Move, Table } from '../engine/table'
import type { GameState } from './game'
import type { Board } from './games/kind'
import { cardName, say, type Texts } from './languages'

const isHouse = (t: Texts, pile: string): pile is House => pile in t.houses

export function pileName(t: Texts, { columns, homes, seats }: Board, pile: string): string {
  if (pile === 'gone') return t.gone
  if (pile === 'waste') return t.waste
  if (seats?.[pile] && columns.includes(pile)) {
    const row = columns.filter((other) => seats[other]!.steps === seats[pile]!.steps)
    return say(t.seat, { row: seats[pile]!.steps + 1, n: row.indexOf(pile) + 1 })
  }
  if (isHouse(t, pile)) return say(t.foundation, { house: t.houses[pile] })
  if (columns.includes(pile)) return say(t.column, { n: columns.indexOf(pile) + 1 })
  if (homes.includes(pile)) return say(t.tower, { n: homes.indexOf(pile) + 1 })
  return pile === 'stock' ? t.stock : say(t.cell, { n: pile.slice(4) })
}

const names = (t: Texts, cards: readonly Card[]) => cards.map((card) => cardName(t, card)).join(', ')

/** One pile, from the top card down, because the top is what can be played. */
function readPile(t: Texts, board: Board, table: Table, pile: string): string {
  const cards = table[pile]!
  const open = cards.filter((card) => card.faceUp).toReversed()
  const hidden = cards.length - open.length
  // Of a tower and of the waste only the top counts.
  const seen = board.columns.includes(pile) ? open : open.slice(0, 1)
  const parts = [seen.length ? names(t, seen) : '', hidden ? say(t.faceDown, { n: hidden }) : ''].filter(Boolean)
  return `${pileName(t, board, pile)}: ${parts.join(', ') || t.empty}.`
}

/** The whole table, beginning with one pile. */
export function readTable(t: Texts, board: Board, table: Table, first?: string): string {
  const { seats } = board
  // Of a pyramid only what is still there and open, and how many cards are not: the rest would be a long list of nothing.
  const isRead = (pile: string) => !seats || !board.columns.includes(pile) || !!table[pile]!.at(-1)?.faceUp
  const piles = [...new Set([...board.columns, ...Object.keys(board.upper), ...Object.keys(seats ?? {})])].filter((pile) => pile !== 'gone' && isRead(pile))
  const hidden = seats ? board.columns.filter((pile) => table[pile]!.some((card) => !card.faceUp)).length : 0
  const order = first && piles.includes(first) ? [first, ...piles.filter((pile) => pile !== first)] : piles
  return [...order.map((pile) => readPile(t, board, table, pile)), ...(hidden ? [`${say(t.faceDown, { n: hidden })}.`] : [])].join(' ')
}

/** What just happened. Empty if there is nothing to say, or if something else on the page says it. */
export function tellOf(t: Texts, board: Board, before: GameState, after: GameState): string {
  if (before.dealt !== after.dealt || before.game !== after.game || before.lesson?.at !== after.lesson?.at) return ''
  const { hint } = after
  if (hint && hint !== before.hint && hint !== 'none') {
    const isStock = hint.from === 'stock' || hint.to === 'stock'
    return `${t.hint}: ${isStock ? t.drawCard : taken(t, board, after.session.table, hint)}.`
  }
  const { session } = after
  const old = before.session
  // While the game finishes by itself, only the win is news.
  if (session === old || session.at === old.at || after.phase !== 'playing') return ''
  if (session.played === old.played) return session.at < old.at ? t.undone : t.redone
  if (session.at !== old.at + 1) return ''
  const { move, steps } = session.played[session.at - 1]!
  const parts: string[] = []
  if (move.to === 'stock') parts.push(t.turnedStock)
  else if (move.from === 'stock') parts.push(say(t.drawn, { cards: session.table.waste ? names(t, session.table.waste.slice(-1)) : names(t, board.columns.map((column) => session.table[column]!.at(-1)!).filter(Boolean)) }))
  else parts.push(taken(t, board, old.table, move))
  for (const step of steps) {
    if (step.kind === 'turn' && step.face === 'up') parts.push(say(t.turned, { card: names(t, session.table[step.pile]!.slice(-1)) }))
    else if (step.kind === 'move' && step.from !== 'stock' && board.homes.includes(step.to) && step.to !== move.to && !board.liftsOff) parts.push(say(t.towerDone, { house: t.houses[session.table[step.to]!.at(-1)!.house] }))
  }
  return parts.map((part) => `${part}.`).join(' ')
}

/** A move in words. Of a pair both cards are named, because both go. */
function taken(t: Texts, board: Board, table: Table, { from, to, count }: Move): string {
  if (!board.liftsOff) return toPlace(t, board, table[from]!.slice(-count), to)
  const partner = to === from ? table[to]!.slice(-2, -1) : to === 'gone' ? [] : table[to]!.slice(-1)
  return toPlace(t, board, [...table[from]!.slice(-1), ...partner], 'gone')
}

const toPlace = (t: Texts, board: Board, cards: readonly Card[], to: string) =>
  say(t.moved, { cards: names(t, cards), pile: pileName(t, board, to) })
