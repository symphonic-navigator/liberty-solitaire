import type { Move, Table } from '../../engine/table'
import { COLUMNS, runOf, spider, TOWERS, type Houses } from '../../rules/spider/rules'
import { suggest } from '../../solver/spider/player'
import { searchWayOn, searchWin } from '../../solver/spider/solve'
import { rate, spiderDeals } from '../deals/spider'
import type { Kind } from './kind'
import { down, lesson } from './lessons'

/** What a place is worth to a run: its own house first, then any other card, then an empty column. */
function rank(table: Table, { from, to, count }: Move): number {
  const top = table[to]!.at(-1)
  return !top ? 2 : top.house === table[from]!.at(-count)?.house ? 0 : 1
}
/** A new row; before it, a card for each empty column. */
const onward = (table: Table): Move | null =>
  spider.stockMove(table) ?? (table.stock!.length ? spider.legalMoves(table).find(({ to }) => !table[to]!.length) ?? null : null)
const teach = (columns: readonly string[], others: Readonly<Record<string, string>>, ...moves: string[]) => lesson(spider.piles, columns, others, ...moves)

export const spiderKind: Kind = {
  id: 'spider',
  codes: { 1: 'S1', 2: 'S2' },
  name: 'Spider',
  version: spider.version,
  board: {
    across: COLUMNS.length,
    columns: COLUMNS,
    homes: TOWERS,
    upper: { stock: 0, ...Object.fromEntries(TOWERS.map((tower, i) => [tower, 2 + i])) },
    upperLeftHanded: { ...Object.fromEntries(TOWERS.map((tower, i) => [tower, i])), stock: 9 },
    stockBy: COLUMNS.length,
  },
  modes: [1, 2],
  risky: false,

  deal: (deal, mode) => spider.deal(deal, { houses: mode as Houses }),
  steps: (table, move) => spider.steps(table, move),
  legalMoves: (table) => spider.legalMoves(table),
  isWon: spider.isWon,
  part: (table, n) => ({ done: TOWERS.filter((tower) => table[tower]!.length).length, all: n }),
  canTake: (table, pile, count) => COLUMNS.includes(pile) && count <= runOf(table[pile]!),
  stockMove: (table) => spider.stockMove(table),
  quickMove(table, pile, count) {
    const moves = spider.legalMoves(table).filter((move) => move.from === pile && move.count === count)
    return moves.sort((a, b) => rank(table, a) - rank(table, b))[0] ?? null
  },
  rank,
  finish: (table) => spider.resolve(table),
  isPass: () => false,
  towers: (table) => TOWERS.map((tower) => table[tower]![0]!.house),

  suggest(table, _, played) {
    // A card has just filled an empty column, for the next row. To empty the column again would lead in a circle.
    const last = played.at(-1)
    if (last && last.from !== 'stock' && table.stock!.length && table[last.to]!.length === last.count) return onward(table)
    return suggest(table)
  },
  *searchWay(table, _, limit) {
    const found = yield* searchWayOn(table, limit, true)
    return found.answer === 'yes' ? found.moves : null
  },
  otherwise: onward,
  // Nobody knows what the stock will bring, so nothing is lost while it holds cards.
  *searchWayOn(table, _, limit) {
    return table.stock!.length ? { answer: 'unknown' } : yield* searchWayOn(table, limit)
  },
  searchWin: (table, _, limit) => searchWin(table, limit),

  factor: (mode) => mode,
  pick: (choice, seen, chance) => spiderDeals.pick(choice, seen, chance),
  oddsOf: (mode, level) => spiderDeals.oddsOf(mode, level),
  verdictOf: (deal, mode) => spiderDeals.verdictOf(deal, mode),
  levelOf: (deal, mode) => spiderDeals.levelOf(deal, mode) ?? rate(deal, mode as Houses),
  lessons: [
    teach(['star 9', 'moon 11', 'sun 6', 'star 2', 'moon 9', 'sun 13, star 5', 'moon 3', 'star 11', 'sun 8', 'moon 1'], {}, 'column6 column3'),
    teach(['sun 9', 'moon 12', 'star 6', 'sun 2', 'moon 8', 'sun 6, star 5, star 4', 'moon 10', 'sun 12', 'moon 2', 'sun 8'], {}, 'column6 column3 2'),
    teach(['moon 9', 'sun 11', 'moon 4', 'sun 7', down('star', 13, 3), 'sun 13', 'moon 6, star 2, star 1', 'sun 9', 'moon 11', 'sun 5'], {}, 'column7 column5 2'),
    teach(['moon 9', 'sun 11', 'moon 4', 'sun 7', 'star 13', 'moon 2', 'sun 5', 'star 9', 'moon 7', 'sun 13'],
      { stock: '-sun 3, -moon 12, -star 6, -sun 1, -moon 8, -star 12, -sun 6, -moon 3, -star 10, -sun 8' }, 'stock column1 10'),
  ],
}
