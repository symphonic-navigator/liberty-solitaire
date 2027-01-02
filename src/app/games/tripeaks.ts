import { PEAKS, SEATS, TIPS, tripeaks } from '../../rules/tripeaks/rules'
import { suggest } from '../../solver/tripeaks/player'
import { searchWayOn, searchWin } from '../../solver/tripeaks/solve'
import { rate, tripeaksDeals } from '../deals/tripeaks'
import type { Kind } from './kind'
import { lesson } from './lessons'

const ROWS = 4
/** Stock and waste lie below the peaks. */
const seats = (stock: number, waste: number) => ({
  ...Object.fromEntries(SEATS.map(({ row, x }, i) => [PEAKS[i], { x, steps: row }])),
  stock: { x: stock, steps: ROWS - 1, below: 1 },
  waste: { x: waste, steps: ROWS - 1, below: 1 },
})
const teach = (others: Readonly<Record<string, string>>, ...moves: string[]) => lesson(tripeaks.piles, [], others, ...moves)

export const tripeaksKind: Kind = {
  id: 'tripeaks',
  codes: { 1: 'T' },
  name: 'TriPeaks',
  version: tripeaks.version,
  board: {
    across: 10,
    columns: PEAKS,
    homes: ['waste'],
    upper: {},
    upperLeftHanded: {},
    seats: seats(3.5, 5),
    seatsLeftHanded: seats(5.5, 4),
    pads: PEAKS.slice(0, TIPS),
  },
  modes: [1],
  codes: { 1: 'T' },
  risky: false,
  clears: true,

  deal: (deal) => tripeaks.deal(deal),
  steps: (table, move) => tripeaks.steps(table, move),
  legalMoves: (table) => tripeaks.legalMoves(table),
  isWon: tripeaks.isWon,
  part: (table, n) => ({ done: PEAKS.slice(0, TIPS).filter((pile) => !table[pile]!.length).length, all: n }),
  canTake: (table, pile, count) => pile !== 'stock' && !!tripeaks.steps(table, { from: pile, to: 'waste', count }),
  stockMove: (table) => tripeaks.stockMove(table),
  turnsLeft: () => 0,
  quickMove: () => null,
  rank: () => 0,
  finish: (table) => tripeaks.resolve(table),
  isPass: ({ from }) => from === 'stock',
  // The cards from the tips have the first numbers.
  towers: (table) => Object.values(table).flat().filter((card) => card.id < TIPS).sort((a, b) => a.id - b.id).map((card) => card.house),

  suggest: (table) => suggest(table),
  // Without a card that fits and without a stock, no search would find more.
  // oxlint-disable-next-line require-yield
  *searchWay() { return null },
  otherwise: () => null,
  searchWayOn: (table, _, limit) => searchWayOn(table, limit),
  searchWin: (table, _, limit) => searchWin(table, limit),

  factor: () => 1,
  pick: (choice, seen, chance) => tripeaksDeals.pick(choice, seen, chance),
  oddsOf: (mode, level) => tripeaksDeals.oddsOf(mode, level),
  verdictOf: (deal, mode) => tripeaksDeals.verdictOf(deal, mode),
  levelOf: (deal, mode) => tripeaksDeals.levelOf(deal, mode) ?? rate(deal),
  lessons: [
    teach({ peak19: 'sun 7', peak20: 'moon 2', peak21: 'comet 9', waste: 'star 8' }, 'peak21 waste'),
    teach({ peak10: '-sun 5', peak19: 'star 4', peak20: 'moon 3', peak21: 'comet 10', peak22: 'sun 2', waste: 'comet 5' }, 'peak19 waste', 'peak20 waste', 'peak22 waste'),
    teach({ peak19: 'sun 12', peak20: 'star 13', peak21: 'moon 1', peak22: 'comet 2', waste: 'moon 11' }, 'peak19 waste', 'peak20 waste', 'peak21 waste', 'peak22 waste'),
    teach({ peak19: 'moon 6', peak20: 'star 10', waste: 'sun 2', stock: '-moon 12, -comet 7' }, 'stock waste', 'peak19 waste'),
  ],
}
