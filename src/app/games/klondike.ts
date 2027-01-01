import type { Move } from '../../engine/table'
import { resolve } from '../../rules/klondike/resolve'
import { COLUMNS, HOUSES, klondike, type Draw } from '../../rules/klondike/rules'
import { easeOf, suggest } from '../../solver/player'
import { searchWay, searchWayOn } from '../../solver/reveal'
import { searchWin } from '../../solver/solve'
import { klondikeDeals, rate } from '../deals/klondike'
import type { Choice, Dealt } from '../deals/list'
import type { Kind } from './kind'

const options = (mode: number) => ({ draw: mode as Draw })
const isDraw = (move: Move) => move.from === 'stock' || move.to === 'stock'
const isColumn = (pile: string) => (COLUMNS as readonly string[]).includes(pile)
const isHome = (pile: string) => (HOUSES as readonly string[]).includes(pile)

/** A really shuffled deck, as in Vegas. Never a deal that brings points: nobody shall see it here first. */
function anyDeal(choice: Choice, chance: () => number): Dealt {
  for (;;) {
    const deal = 1 + Math.floor(chance() * (2 ** 32 - 1))
    if (![1, 3].some((draw) => klondikeDeals.levelOf(deal, draw))) return { deal, level: choice.level, again: false }
  }
}

export const klondikeKind: Kind = {
  id: 'klondike',
  name: 'Klondike',
  version: klondike.version,
  board: {
    across: 7,
    columns: COLUMNS,
    homes: HOUSES,
    upper: { stock: 0, waste: 1, ...Object.fromEntries(HOUSES.map((house, i) => [house, 3 + i])) },
    fanned: 'waste',
  },
  modes: [1, 3],
  risky: true,

  deal: (deal, mode) => klondike.deal(deal, options(mode)),
  steps: (table, move, mode) => klondike.steps(table, move, options(mode)),
  legalMoves: (table, mode) => klondike.legalMoves(table, options(mode)),
  isWon: klondike.isWon,
  // Only the top card, except in a column, where a run may come along.
  canTake: (table, pile, count) => pile !== 'stock' && (count === 1 || isColumn(pile)) && table[pile]!.slice(-count).every((c) => c.faceUp),
  stockMove: (table, mode) => klondike.drawMove(table, options(mode)),
  quickMove: (table, pile, count, mode) => (count === 1 ? klondike.homeMove(table, pile, options(mode)) : null),
  rank: (_, { to }) => (isHome(to) ? 0 : 1),
  finish: (table, mode) => resolve(table, options(mode)),
  isPass: isDraw,
  towers: () => HOUSES,

  suggest(table, mode, played) {
    const move = suggest(table)
    if (move) return move
    // To draw makes sense until every card that can come up has come up, since the last move that wasn't a draw.
    const turnovers = played.slice(played.findLastIndex((m) => !isDraw(m)) + 1).filter((m) => m.to === 'stock').length
    return turnovers > 1 ? null : klondike.drawMove(table, options(mode))
  },
  searchWay: (table, mode, limit) => searchWay(table, options(mode), limit),
  otherwise: () => null,
  searchWayOn: (table, mode, limit) => searchWayOn(table, options(mode), limit),
  searchWin: (table, mode, limit) => searchWin(table, options(mode), limit),

  factor: (mode) => (mode === 3 ? 2 : 1),
  pick: (choice, seen, chance) => (choice.vegas ? anyDeal(choice, chance) : klondikeDeals.pick(choice, seen, chance)),
  oddsOf: (mode, level) => klondikeDeals.oddsOf(mode, level),
  // A deal that the simple player wins can be won, whatever the solver would find.
  verdictOf: (deal, mode) => klondikeDeals.verdictOf(deal, mode) ?? (easeOf(klondike.deal(deal, options(mode)), options(mode), deal) ? 'yes' : null),
  /** The level of any deal: from the list, or else measured on the spot. */
  levelOf: (deal, mode) => klondikeDeals.levelOf(deal, mode) ?? rate(deal, mode as Draw),
  lessons: [],
}
