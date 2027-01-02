import { CELLS, COLUMNS, freecell, HOUSES } from '../../rules/freecell/rules'
import { suggest } from '../../solver/freecell/player'
import { searchWin } from '../../solver/freecell/solve'
import { freecellDeals, rate } from '../deals/freecell'
import type { Kind } from './kind'
import { lesson } from './lessons'

const isHome = (pile: string) => (HOUSES as readonly string[]).includes(pile)
const teach = (columns: readonly string[], others: Readonly<Record<string, string>>, ...moves: string[]) => lesson(freecell.piles, columns, others, ...moves)

export const freecellKind: Kind = {
  id: 'freecell',
  codes: { 1: 'F' },
  name: 'FreeCell',
  version: freecell.version,
  board: {
    across: COLUMNS.length,
    columns: COLUMNS,
    homes: HOUSES,
    upper: Object.fromEntries([...CELLS, ...HOUSES].map((pile, i) => [pile, i])),
    upperLeftHanded: Object.fromEntries([...HOUSES, ...CELLS].map((pile, i) => [pile, i])),
  },
  modes: [1],
  risky: false,

  deal: (deal) => freecell.deal(deal),
  steps: (table, move) => freecell.steps(table, move),
  legalMoves: (table) => freecell.legalMoves(table),
  isWon: freecell.isWon,
  part: (table, n) => ({ done: HOUSES.filter((house) => table[house]!.length >= n).length, all: HOUSES.length }),
  canTake: freecell.canLift,
  stockMove: () => null,
  quickMove(table, pile, count) {
    if (count !== 1) return null
    const cell = CELLS.find((name) => !table[name]!.length)
    return freecell.homeMove(table, pile) ?? (cell && COLUMNS.includes(pile) ? { from: pile, to: cell, count } : null)
  },
  rank: (table, { to }) => (isHome(to) ? 0 : CELLS.includes(to) ? 3 : table[to]!.length ? 1 : 2),
  finish: (table) => freecell.resolve(table),
  isPass: () => false,
  towers: () => HOUSES,

  // All cards lie open, so a hint may think to the very end before it says anything.
  suggest: () => null,
  *searchWay(table, _, limit) {
    const found = yield* searchWin(table, limit)
    return found.answer === 'yes' ? found.moves : null
  },
  otherwise: suggest,
  searchWayOn: (table, _, limit) => searchWin(table, limit),
  searchWin: (table, _, limit) => searchWin(table, limit),

  factor: () => 1,
  pick: (choice, seen, chance) => freecellDeals.pick(choice, seen, chance),
  oddsOf: (mode, level) => freecellDeals.oddsOf(mode, level),
  verdictOf: (deal, mode) => freecellDeals.verdictOf(deal, mode),
  levelOf: (deal, mode) => freecellDeals.levelOf(deal, mode) ?? rate(deal),
  lessons: [
    teach(['star 12', 'sun 10, moon 7', 'moon 4', 'star 2, comet 6', 'sun 9', 'moon 11', 'comet 3', 'star 8'], {}, 'column4 column2'),
    teach(['moon 12', 'comet 9, moon 5', 'sun 11', 'star 2', 'sun 4, star 9', 'moon 7', 'comet 12', 'star 11'], {}, 'column5 cell1', 'column5 column2'),
    teach(['comet 11', 'sun 13, star 9', 'moon 2', 'comet 3', 'moon 12, sun 8, star 7, comet 6', 'moon 4', 'sun 10', 'comet 1'], {}, 'column5 column2 3'),
    teach(['moon 13', 'sun 9', 'star 6', '', 'star 1, comet 12', 'moon 10', 'sun 5', 'moon 3'], { cell1: 'comet 7', cell2: 'sun 4' }, 'column5 column4'),
    teach(['moon 11', 'star 9, sun 2', 'comet 10', 'moon 6', 'star 5, sun 1', 'comet 8', 'moon 9', 'comet 13'], { star: 'star 1', cell1: 'moon 4' }, 'column5 sun', 'column2 sun'),
  ],
}
