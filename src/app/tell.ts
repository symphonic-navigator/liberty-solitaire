// What a screen reader says about the table. Pure words: who speaks them is not known here.
import type { Card, House, Table } from '../engine/table'
import type { GameState } from './game'
import type { Board } from './games/kind'
import { cardName, say, type Texts } from './languages'

const isHouse = (t: Texts, pile: string): pile is House => pile in t.houses

export function pileName(t: Texts, { columns, homes }: Board, pile: string): string {
  if (isHouse(t, pile)) return say(t.foundation, { house: t.houses[pile] })
  if (columns.includes(pile)) return say(t.column, { n: columns.indexOf(pile) + 1 })
  if (homes.includes(pile)) return say(t.tower, { n: homes.indexOf(pile) + 1 })
  return pile === 'stock' ? t.stock : pile === 'waste' ? t.waste : say(t.cell, { n: pile.slice(4) })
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
  const piles = [...board.columns, ...Object.keys(board.upper)]
  const order = first && piles.includes(first) ? [first, ...piles.filter((pile) => pile !== first)] : piles
  return order.map((pile) => readPile(t, board, table, pile)).join(' ')
}

/** What just happened. Empty if there is nothing to say, or if something else on the page says it. */
export function tellOf(t: Texts, board: Board, before: GameState, after: GameState): string {
  if (before.dealt !== after.dealt || before.game !== after.game || before.lesson?.at !== after.lesson?.at) return ''
  const { hint } = after
  if (hint && hint !== before.hint && hint !== 'none') {
    const cards = after.session.table[hint.from]!.slice(-hint.count)
    const isStock = hint.from === 'stock' || hint.to === 'stock'
    return `${t.hint}: ${isStock ? t.drawCard : toPlace(t, board, cards, hint.to)}.`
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
  else parts.push(toPlace(t, board, old.table[move.from]!.slice(-move.count), move.to))
  for (const step of steps) {
    if (step.kind === 'turn' && step.face === 'up') parts.push(say(t.turned, { card: names(t, session.table[step.pile]!.slice(-1)) }))
    else if (step.kind === 'move' && step.from !== 'stock' && board.homes.includes(step.to) && step.to !== move.to) parts.push(say(t.towerDone, { house: t.houses[session.table[step.to]!.at(-1)!.house] }))
  }
  return parts.map((part) => `${part}.`).join(' ')
}

const toPlace = (t: Texts, board: Board, cards: readonly Card[], to: string) =>
  say(t.moved, { cards: names(t, cards), pile: pileName(t, board, to) })
