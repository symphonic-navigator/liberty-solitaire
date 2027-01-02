import { GONE, pyramid, PYRAMID, ROWS, SEATS, turnsLeft } from '../../rules/pyramid/rules'
import { easeOf, suggest } from '../../solver/pyramid/player'
import { isKnown, searchWayOn, searchWin } from '../../solver/pyramid/solve'
import { pyramidDeals, rate } from '../deals/pyramid'
import type { Kind } from './kind'
import { lesson } from './lessons'

/** Somewhat wider than its lowest row, so that the waste has room beside it. */
const ASIDE = 0.5
const seats = (aside: number) => Object.fromEntries(SEATS.map(({ row, place }, i) => [PYRAMID[i], { x: aside + (ROWS - 1 - row) / 2 + place, steps: row }]))
const teach = (others: Readonly<Record<string, string>>, ...moves: string[]) => lesson(pyramid.piles, [], others, ...moves)

export const pyramidKind: Kind = {
  id: 'pyramid',
  codes: { 1: 'P' },
  name: 'Pyramid',
  version: pyramid.version,
  board: {
    across: ROWS + ASIDE,
    columns: PYRAMID,
    homes: [GONE],
    upper: { stock: 0, waste: 1, [GONE]: ROWS - 1 + ASIDE },
    // The second card of the waste sticks out to the right, towards the stock.
    upperLeftHanded: { [GONE]: 0, waste: ROWS - 2, stock: ROWS - 1 + ASIDE },
    fanned: 'waste',
    fans: 2,
    seats: seats(ASIDE),
    seatsLeftHanded: seats(0),
    pads: [PYRAMID[0]!],
    liftsOff: true,
    numbers: true,
  },
  modes: [1],
  codes: { 1: 'P' },
  risky: true,
  clears: true,

  deal: (deal) => pyramid.deal(deal),
  steps: (table, move) => pyramid.steps(table, move),
  legalMoves: (table) => pyramid.legalMoves(table),
  isWon: pyramid.isWon,
  // The lowest rows.
  part: (table, n) => ({
    done: Array.from({ length: n }, (_, i) => ROWS - 1 - i).filter((row) => SEATS.every((seat, i) => seat.row !== row || !table[PYRAMID[i]!]!.length)).length,
    all: n,
  }),
  canTake: (table, pile, count) => count === 1 && pyramid.legalMoves(table).some((move) => move.from === pile && move.to !== 'stock'),
  stockMove: (table) => pyramid.stockMove(table),
  turnsLeft,
  quickMove: () => null,
  // A partner in the pyramid rather than one on the waste.
  rank: (_, { to }) => (to === GONE ? 0 : to === 'waste' ? 2 : 1),
  finish: (table) => pyramid.resolve(table),
  isPass: ({ from, to }) => from === 'stock' || to === 'stock',
  // The card from the tip has the number 0.
  towers: (table) => Object.values(table).flat().filter((card) => card.id === 0).map((card) => card.house),

  // Once the player has seen every card, a hint may think to the end before it says anything.
  suggest: (table) => (isKnown(table) ? null : suggest(table)),
  *searchWay(table, _, limit) {
    const found = yield* searchWin(table, limit)
    return found.answer === 'yes' ? found.moves : null
  },
  otherwise: suggest,
  searchWayOn: (table, _, limit) => searchWayOn(table, limit),
  searchWin: (table, _, limit) => searchWin(table, limit),

  factor: () => 1,
  pick: (choice, seen, chance) => pyramidDeals.pick(choice, seen, chance),
  oddsOf: (mode, level) => pyramidDeals.oddsOf(mode, level),
  // A deal that the simple player wins can be won, whatever the solver would find.
  verdictOf: (deal, mode) => pyramidDeals.verdictOf(deal, mode) ?? (easeOf(pyramid.deal(deal), deal) ? 'yes' : null),
  levelOf: (deal, mode) => pyramidDeals.levelOf(deal, mode) ?? rate(deal),
  lessons: [
    teach({ pyramid16: 'moon 3', pyramid22: 'sun 9', pyramid23: 'star 4', pyramid24: 'comet 2' }, 'pyramid22 pyramid23'),
    teach({ pyramid22: 'star 13', pyramid23: 'moon 2', pyramid24: 'sun 6', pyramid25: 'comet 11' }, 'pyramid22 gone', 'pyramid23 pyramid25'),
    teach({ pyramid11: 'sun 12', pyramid16: 'star 6', pyramid17: 'comet 7', pyramid18: 'moon 1' }, 'pyramid16 pyramid17', 'pyramid11 pyramid18'),
    teach({ pyramid16: 'sun 8', pyramid17: 'moon 10', stock: '-star 3, -comet 5' }, 'stock waste', 'waste pyramid16', 'stock waste', 'waste pyramid17'),
  ],
}
