import type { Move } from '../../engine/table'
import { resolve } from '../../rules/klondike/resolve'
import { COLUMNS, HOUSES, klondike, type Draw } from '../../rules/klondike/rules'
import { easeOf, suggest } from '../../solver/player'
import { searchWay, searchWayOn } from '../../solver/reveal'
import { searchWin } from '../../solver/solve'
import { klondikeDeals, rate } from '../deals/klondike'
import type { Choice, Dealt } from '../deals/list'
import type { Kind } from './kind'
import { lesson } from './lessons'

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
const teach = (columns: readonly string[], others: Readonly<Record<string, string>>, ...moves: string[]) => lesson(klondike.piles, columns, others, ...moves)

export const klondikeKind: Kind = {
  id: 'klondike',
  codes: { 1: 'K1', 3: 'K3' },
  name: 'Klondike',
  version: klondike.version,
  board: {
    across: 7,
    columns: COLUMNS,
    homes: HOUSES,
    upper: { stock: 0, waste: 1, ...Object.fromEntries(HOUSES.map((house, i) => [house, 3 + i])) },
    // The waste keeps a free place beside it, because it fans out to the right.
    upperLeftHanded: { ...Object.fromEntries(HOUSES.map((house, i) => [house, i])), waste: 4, stock: 6 },
    fanned: 'waste',
  },
  modes: [1, 3],
  risky: true,

  deal: (deal, mode) => klondike.deal(deal, options(mode)),
  steps: (table, move, mode) => klondike.steps(table, move, options(mode)),
  legalMoves: (table, mode) => klondike.legalMoves(table, options(mode)),
  isWon: klondike.isWon,
  part: (table, n) => ({ done: HOUSES.filter((house) => table[house]!.length >= n).length, all: HOUSES.length }),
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
  lessons: [
    teach(['star 13', 'sun 11', 'moon 7', 'comet 2', 'star 4, sun 6', 'moon 9', 'comet 12'], {}, 'column5 column3'),
    teach(['moon 12', 'sun 8', '-comet 3, -star 9, moon 5', 'star 11', 'comet 6', 'sun 13', 'moon 2'], {}, 'column3 column5'),
    teach(['sun 13', 'star 8', 'comet 5', 'moon 11', 'sun 3', 'star 6', 'moon 13'], { stock: '-sun 10' }, 'stock waste', 'waste column4'),
    teach(['star 7', '', 'comet 9', '-sun 4, moon 13, comet 12', 'star 2', 'sun 11', 'moon 5'], {}, 'column4 column2 2'),
    teach(['moon 10', 'comet 8', 'star 12, sun 2', 'moon 3', 'sun 7', 'star 5, sun 1', 'comet 13'], {}, 'column6 sun', 'column3 sun'),
  ],
}
