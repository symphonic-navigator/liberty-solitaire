import { applySteps, type Card, type Move, type Table } from '../../engine/table'
import { CELLS, COLUMNS, freecell, HOUSES } from '../../rules/freecell/rules'
import { houseOf, isRed, numberOf, valueOf } from '../position'

export type Solution = { readonly answer: 'yes'; readonly moves: Move[] } | { readonly answer: 'no' | 'unknown' }

/** For searching, a card is a letter: its number from 0 to 51, moved up to where letters are. */
const A = 65
const letterOf = (card: Card) => String.fromCharCode(numberOf(card) + A)
const lastOf = (cards: string) => cards.charCodeAt(cards.length - 1) - A
const follows = (upper: number, lower: number) => isRed(upper) !== isRed(lower) && valueOf(upper) === valueOf(lower) - 1

export interface Position {
  /** The cards of each column, lowest first. */
  readonly columns: readonly string[]
  /** A letter for each card in a cell. Which cell it is doesn't matter. */
  readonly cells: string
  /** How many cards each house has at home. */
  readonly home: readonly number[]
}
/** A column from 0 to 7, the letter of a card in a cell, or where it goes. */
export interface Step {
  readonly from: number | string
  readonly to: number | 'cell' | 'home'
  readonly count: number
}

export const positionOf = (table: Table): Position => ({
  columns: COLUMNS.map((column) => table[column]!.map(letterOf).join('')),
  cells: CELLS.flatMap((cell) => table[cell]!.map(letterOf)).sort().join(''),
  home: HOUSES.map((house) => table[house]!.length),
})

/** Swapped columns and cells make no difference. */
export const nameOf = ({ columns, cells, home }: Position) => `${columns.toSorted().join()}/${cells}/${home.join()}`

const isNext = ({ home }: Position, card: number) => home[houseOf(card)] === valueOf(card) - 1
/** Whatever could lie on this card can go home itself, so nothing will need it. */
function isFree({ home }: Position, card: number) {
  const value = valueOf(card)
  const other = isRed(card) ? 2 : 0
  return home[other]! >= value - 2 && home[other + 1]! >= value - 2 && home[houseOf(card) ^ 1]! >= value - 3
}

/** How many cards on top of the column form a run. */
export function runOf(column: string): number {
  let count = Math.min(1, column.length)
  while (count < column.length && follows(column.charCodeAt(column.length - count) - A, column.charCodeAt(column.length - count - 1) - A)) count++
  return count
}

/**
 * Everything that can be done, apart from what can never matter: all empty cells are alike, and so are all empty columns;
 * a whole column doesn't move to an empty one; and a card that nothing will need goes home at once, without a choice.
 */
export function stepsFrom(at: Position): Step[] {
  const { columns, cells } = at
  const homeward: Step[] = []
  for (let from = 0; from < columns.length; from++) {
    const column = columns[from]!
    if (column && isNext(at, lastOf(column))) homeward.push({ from, to: 'home', count: 1 })
  }
  for (const from of cells) if (isNext(at, from.charCodeAt(0) - A)) homeward.push({ from, to: 'home', count: 1 })
  const free = homeward.find(({ from }) => isFree(at, typeof from === 'number' ? lastOf(columns[from]!) : from.charCodeAt(0) - A))
  if (free) return [free]

  const out = homeward
  const empty = columns.indexOf('')
  const emptyColumns = columns.filter((column) => !column).length
  const emptyCells = CELLS.length - cells.length
  const room = (emptyCells + 1) * 2 ** emptyColumns
  for (let from = 0; from < columns.length; from++) {
    const column = columns[from]!
    if (!column) continue
    const run = runOf(column)
    for (let count = 1; count <= Math.min(run, room); count++) {
      const card = column.charCodeAt(column.length - count) - A
      for (let to = 0; to < columns.length; to++) {
        if (to !== from && columns[to] && follows(card, lastOf(columns[to]!))) out.push({ from, to, count })
      }
      if (empty >= 0 && count < column.length && count <= room / 2) out.push({ from, to: empty, count })
    }
    if (emptyCells) out.push({ from, to: 'cell', count: 1 })
  }
  for (const from of cells) {
    for (let to = 0; to < columns.length; to++) {
      if (columns[to] ? follows(from.charCodeAt(0) - A, lastOf(columns[to]!)) : to === empty) out.push({ from, to, count: 1 })
    }
  }
  return out
}

export function after({ columns, cells, home }: Position, { from, to, count }: Step): Position {
  const cards = typeof from === 'number' ? columns[from]!.slice(-count) : from
  const nextColumns = [...columns]
  let nextCells = cells
  let nextHome = home
  if (typeof from === 'number') nextColumns[from] = columns[from]!.slice(0, -count)
  else nextCells = cells.replace(from, '')
  if (to === 'cell') nextCells = [...nextCells, cards].sort().join('')
  else if (to === 'home') nextHome = home.map((n, house) => (house === houseOf(cards.charCodeAt(0) - A) ? n + 1 : n))
  else nextColumns[to] += cards
  return { columns: nextColumns, cells: nextCells, home: nextHome }
}

/** How far this seems from a win: what isn't home yet, what lies on a lower card and has to move, and what fills the cells. */
export function distance({ columns, cells, home }: Position): number {
  let far = cells.length * 2
  for (const count of home) far += (13 - count) * 2
  for (const column of columns) {
    let lowest = 99
    for (let i = 0; i < column.length; i++) {
      const value = valueOf(column.charCodeAt(i) - A)
      if (value > lowest) far += 3
      else lowest = value
      if (i && !follows(column.charCodeAt(i) - A, column.charCodeAt(i - 1) - A)) far += 1
    }
    if (!column) far -= 3
  }
  return far
}

interface Node { readonly at: Position; readonly step: Step | null; readonly before: Node | null; readonly deep: number }

/**
 * Looks for a win, the most promising positions first, in portions: it yields now and then, so that the page can breathe.
 * "no" is said only after every position that can be reached was looked at.
 */
export function* searchWin(table: Table, limit: number): Generator<void, Solution> {
  const start = positionOf(table)
  const seen = new Set([nameOf(start)])
  /** By how good they look. Within one shelf the last comes first. */
  const shelves: Node[][] = []
  const put = (node: Node) => {
    const shelf = Math.max(0, distance(node.at) * 4 + node.deep)
    ;(shelves[shelf] ??= []).push(node)
    if (shelf < lowest) lowest = shelf
  }
  let lowest = Infinity
  put({ at: start, step: null, before: null, deep: 0 })
  for (let count = 1; ; count++) {
    if (count % 200 === 0) yield
    while (lowest < shelves.length && !shelves[lowest]?.length) lowest++
    const node = shelves[lowest]?.pop()
    if (!node) return { answer: 'no' }
    if (node.at.home.every((n) => n === 13)) return { answer: 'yes', moves: asMoves(table, pathTo(node)) }
    for (const step of stepsFrom(node.at)) {
      const at = after(node.at, step)
      const name = nameOf(at)
      if (seen.has(name)) continue
      if (seen.size >= limit) return { answer: 'unknown' }
      seen.add(name)
      put({ at, step, before: node, deep: node.deep + 1 })
    }
  }
}

/** A step as a move of the game, with the piles by their names. */
export function asMove(table: Table, { from, to, count }: Step): Move {
  const source = typeof from === 'number' ? COLUMNS[from]! : CELLS.find((cell) => table[cell]!.some((card) => letterOf(card) === from))!
  if (to === 'home') return { from: source, to: table[source]!.at(-1)!.house, count }
  return { from: source, to: to === 'cell' ? CELLS.find((cell) => !table[cell]!.length)! : COLUMNS[to]!, count }
}

function pathTo(end: Node): Step[] {
  const path: Step[] = []
  for (let node: Node | null = end; node?.step; node = node.before) path.push(node.step)
  return path.reverse()
}

/** Steps as moves of the game. The rules check every one of them. */
export function asMoves(start: Table, path: readonly Step[]): Move[] {
  let table = start
  return path.map((step) => {
    const move = asMove(table, step)
    const steps = freecell.steps(table, move)
    if (!steps) throw new Error(`The solver made an illegal move from ${move.from} to ${move.to}`)
    table = applySteps(table, steps)
    return move
  })
}

/** The whole search in one go. */
export function solve(table: Table, limit: number): Solution {
  const search = searchWin(table, limit)
  for (;;) {
    const step = search.next()
    if (step.done) return step.value
  }
}
