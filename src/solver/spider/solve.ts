import { applySteps, type Move, type Table } from '../../engine/table'
import { COLUMNS, spider } from '../../rules/spider/rules'
import { after, dealt, letters, movesFrom, nameOf, positionOf, runOf, worth, type Position, type Step } from './position'

/** "no" is never said about a whole deal: nobody can look through all of them. */
export type Solution = { readonly answer: 'yes'; readonly moves: Move[] } | { readonly answer: 'no' | 'unknown' }

export interface Node { readonly at: Position; readonly worth: number; readonly step: Step | null; readonly before: Node | null }

const nodeOf = (at: Position, step: Step | null, before: Node | null, mood = 0): Node => ({ at, worth: worth(at) + mood, step, before })
const better = (a: Node, b: Node) => b.worth - a.worth
const WIDTHS = [60, 180, 540]
/** Moves between two rows from the stock, and after the last. */
const BETWEEN = 70
const AT_LAST = 250

/** Moves as they make sense for a win: part of a run moves only to join its own house. */
function sensible(node: Node, mood: () => number): Node[] {
  const { columns, covered } = node.at
  const out: Node[] = []
  for (const step of movesFrom(node.at)) {
    const { from, to, count } = step
    const column = columns[from]!
    if (count < runOf(column, covered[from]!)) {
      const target = columns[to]!
      if (!target || column.charCodeAt(column.length - count) !== target.charCodeAt(target.length - 1) - 1) continue
    }
    out.push(nodeOf(after(node.at, from, to, count), step, node, mood()))
  }
  return out
}

/** A row can be dealt only when no column is empty, so each gets the cards that are missed least. */
function filled(node: Node): Node | null {
  for (let guard = 0; guard < 20; guard++) {
    const empty = node.at.columns.indexOf('')
    if (empty < 0) return node
    let best: Node | null = null
    node.at.columns.forEach((column, from) => {
      if (column.length < 2) return
      const run = runOf(column, node.at.covered[from]!)
      const count = run < column.length ? run : 1
      const next = nodeOf(after(node.at, from, empty, count), { from, to: empty, count }, node)
      if (!best || next.worth > best.worth) best = next
    })
    if (!best) return null
    node = best
  }
  return null
}

interface Limits {
  /** How many positions are followed side by side. */
  readonly width: number
  /** How many may be looked at. */
  readonly most: number
  /** Added to what each position is worth. */
  readonly mood?: () => number
}

/**
 * From row to row of the stock it follows only the most promising positions, side by side. Returns the win, or null.
 * In portions: it yields now and then, so that the page can breathe.
 */
export function* follow(table: Table, { width, most, mood = () => 0 }: Limits): Generator<void, Node | null> {
  const letter = letters()
  const stock = table.stock!.toReversed().map(letter).join('')
  const rows = Array.from({ length: stock.length / 10 }, (_, i) => stock.slice(i * 10, i * 10 + 10))
  let starts = [nodeOf(positionOf(table, letter), null, null)]
  let looked = 0
  for (let stage = 0; stage <= rows.length && starts.length; stage++) {
    const last = stage === rows.length
    const seen = new Set(starts.map((node) => nameOf(node.at)))
    let pool = [...starts]
    let beam = starts
    for (let deep = 0; deep < (last ? AT_LAST : BETWEEN) && beam.length; deep++) {
      const next: Node[] = []
      for (const node of beam) {
        for (const child of sensible(node, mood)) {
          if (child.at.towers === 8) return child
          const name = nameOf(child.at)
          if (seen.has(name)) continue
          seen.add(name)
          next.push(child)
          if (++looked % 300 === 0) yield
        }
      }
      if (looked > most) return null
      beam = next.sort(better).slice(0, width)
      if (last) continue
      pool.push(...beam)
      if (pool.length > width * 6) pool = pool.sort(better).slice(0, width * 2)
    }
    if (last) break
    const known = new Set<string>()
    starts = pool.sort(better).slice(0, width * 2).flatMap((node) => {
      const ready = filled(node)
      if (!ready) return []
      const next = nodeOf(dealt(ready.at, rows[stage]!), 'deal', ready)
      const name = nameOf(next.at)
      if (known.has(name)) return []
      known.add(name)
      return [next]
    }).sort(better).slice(0, width)
  }
  return null
}

/** Looks for a win, knowing every card: first along few ways, then along more of them. */
export function* searchWin(table: Table, most: number): Generator<void, Solution> {
  for (const width of WIDTHS) {
    const win = yield* follow(table, { width, most })
    if (win) return { answer: 'yes', moves: asMoves(table, win) }
  }
  return { answer: 'unknown' }
}

/** The way to a position as moves of the game. The rules check every one of them. */
export function asMoves(start: Table, end: Node): Move[] {
  const path: Step[] = []
  for (let node: Node | null = end; node?.step; node = node.before) path.push(node.step)
  let table = start
  return path.reverse().map((step) => {
    const move = step === 'deal' ? spider.stockMove(table)! : { from: COLUMNS[step.from]!, to: COLUMNS[step.to]!, count: step.count }
    const steps = spider.steps(table, move)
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

/**
 * Is there a way on without the stock? As long as cards lie face down, that means turning over another one; with every
 * card face up it means winning. Every move is tried, with no shortcuts but that columns may be swapped, so "no" is certain.
 * It uses no hidden card: the search ends where the first one would turn over. `shortest` goes wide instead of deep.
 */
export function* searchWayOn(table: Table, limit: number, shortest = false): Generator<void, Solution> {
  const start = nodeOf(positionOf(table, letters()), null, null)
  const sum = (covered: readonly number[]) => covered.reduce((a, b) => a + b, 0)
  const hidden = sum(start.at.covered)
  const isOn = ({ at }: Node) => (hidden ? sum(at.covered) < hidden : at.towers === 8)
  const seen = new Set([nameOf(start.at)])
  const open = [start]
  for (let count = 0; count < open.length || (!shortest && open.length); count++) {
    if (count % 200 === 199) yield
    const node = shortest ? open[count]! : open.pop()!
    const next: Node[] = []
    for (const step of movesFrom(node.at)) {
      const child = nodeOf(after(node.at, step.from, step.to, step.count), step, node)
      if (isOn(child)) return { answer: 'yes', moves: asMoves(table, child) }
      const name = nameOf(child.at)
      if (seen.has(name)) continue
      if (seen.size >= limit) return { answer: 'unknown' }
      seen.add(name)
      next.push(child)
    }
    open.push(...next.sort((a, b) => a.worth - b.worth))
  }
  return { answer: 'no' }
}
