// Solves and rates deals of every game but Klondike and writes the list that ships with the game: pnpm rate:more freecell
// Every deal in it has a win that the rules have replayed. The same settings always give the same list.
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { applySteps, type Move, type Table } from '../src/engine/table'
import { freecell } from '../src/rules/freecell/rules'
import { easeOf as easeOfFreecell } from '../src/solver/freecell/player'
import { solve as solveFreecell } from '../src/solver/freecell/solve'
import { pyramid } from '../src/rules/pyramid/rules'
import { easeOf as easeOfPyramid } from '../src/solver/pyramid/player'
import { solve as solvePyramid } from '../src/solver/pyramid/solve'
import { spider, type Houses } from '../src/rules/spider/rules'
import { easeOf as easeOfSpider } from '../src/solver/spider/player'
import { solve as solveSpider } from '../src/solver/spider/solve'
import { tripeaks } from '../src/rules/tripeaks/rules'
import { easeOf as easeOfTriPeaks } from '../src/solver/tripeaks/player'
import { solve as solveTriPeaks } from '../src/solver/tripeaks/solve'

const LEVELS = ['easy', 'medium', 'hard'] as const
const BLOCK = 20

interface Rated {
  readonly modes: readonly number[]
  readonly perLevel: number
  /** So many deals are rated for each mode, from this number on. */
  readonly deals: number
  readonly first: (mode: number) => number
  deal(deal: number, mode: number): Table
  /** One deal in so many can't be won, where that is mixed in. */
  readonly odds?: Readonly<Record<(typeof LEVELS)[number], number>>
  steps: typeof freecell.steps
  isWon(table: Table): boolean
  /** "no" is proved, null is not known. */
  solve(table: Table, mode: number): readonly Move[] | 'no' | null
  easeOf(table: Table, deal: number, mode: number): number
}

const GAMES: Record<string, Rated> = {
  freecell: {
    modes: [1], perLevel: 3000, deals: 10_500, first: () => 1,
    deal: freecell.deal, steps: freecell.steps, isWon: freecell.isWon,
    solve: (table) => {
      const solution = solveFreecell(table, 100_000)
      return solution.answer === 'yes' ? solution.moves : null
    },
    easeOf: (table, deal) => easeOfFreecell(table, deal),
  },
  // Different numbers for one house and for two, so that nobody meets the same cards in both.
  spider: {
    modes: [1, 2], perLevel: 1000, deals: 3600, first: (mode) => (mode === 1 ? 1 : 1_000_001),
    deal: (deal, mode) => spider.deal(deal, { houses: mode as Houses }), steps: spider.steps, isWon: spider.isWon,
    solve: (table) => {
      const solution = solveSpider(table, 1_000_000)
      return solution.answer === 'yes' ? solution.moves : null
    },
    easeOf: (table, deal, mode) => easeOfSpider(table, mode as Houses, deal),
  },
  pyramid: {
    modes: [1], perLevel: 3000, deals: 14_500, first: () => 1, odds: { easy: 20, medium: 10, hard: 5 },
    deal: pyramid.deal, steps: pyramid.steps, isWon: pyramid.isWon,
    solve: (table) => {
      const solution = solvePyramid(table, 1_000_000)
      return solution.answer === 'yes' ? solution.moves : solution.answer === 'no' ? 'no' : null
    },
    easeOf: (table, deal) => easeOfPyramid(table, deal),
  },
  tripeaks: {
    modes: [1], perLevel: 3000, deals: 10_500, first: () => 1,
    deal: tripeaks.deal, steps: tripeaks.steps, isWon: tripeaks.isWon,
    solve: (table) => {
      const solution = solveTriPeaks(table, 2_000_000)
      return solution.answer === 'yes' ? solution.moves : null
    },
    easeOf: (table, deal) => easeOfTriPeaks(table, deal),
  },
}

interface Job { readonly mode: number; readonly from: number }
const game = GAMES[isMainThread ? process.argv[2]! : (workerData as string)]!

type Result = number | 'no' | null
/** How easy each deal is, "no" where it is proved that there is no win, or null where the solver found none. */
function rate({ mode, from }: Job): Result[] {
  return Array.from({ length: BLOCK }, (_, i) => {
    const table = game.deal(from + i, mode)
    const moves = game.solve(table, mode)
    if (moves === 'no' && game.easeOf(table, from + i, mode) > 0) throw new Error(`Deal ${from + i} was won, but the solver says no`)
    if (!moves || moves === 'no') return moves
    const end = moves.reduce((at, move) => applySteps(at, game.steps(at, move)!), table)
    if (!game.isWon(end)) throw new Error(`Deal ${from + i}: the solver's moves don't win`)
    return game.easeOf(table, from + i, mode)
  })
}

if (!isMainThread) {
  parentPort!.on('message', (job: Job) => parentPort!.postMessage(rate(job)))
} else {
  const name = process.argv[2]!
  const threads = Array.from({ length: availableParallelism() }, () => new Worker(new URL(import.meta.url), { workerData: name }))
  const run = (worker: Worker, job: Job) =>
    new Promise<Result[]>((done, fail) => {
      worker.once('error', fail)
      worker.once('message', (result: Result[]) => {
        worker.off('error', fail)
        done(result)
      })
      worker.postMessage(job)
    })
  const gaps = (deals: number[]) => deals.map((deal, i) => deal - (deals[i - 1] ?? 0))

  async function list(mode: number) {
    const winnable: { deal: number; ease: number }[] = []
    const unwinnable: number[] = []
    let next = 0
    await Promise.all(threads.map(async (worker) => {
      while (next < game.deals) {
        const from = game.first(mode) + next
        next += BLOCK
        const results = await run(worker, { mode, from })
        results.forEach((result, i) => {
          if (typeof result === 'number') winnable.push({ deal: from + i, ease: result })
          else if (result === 'no') unwinnable.push(from + i)
        })
        if ((from - game.first(mode)) % 500 === 0) console.log(`mode ${mode}: ${next} deals, ${winnable.length} winnable`)
      }
    }))
    unwinnable.sort((a, b) => a - b)
    winnable.sort((a, b) => b.ease - a.ease || a.deal - b.deal)
    const scan = { deals: next, winnable: winnable.length, ...(game.odds && { unwinnable: unwinnable.length }) }
    const third = Math.floor(winnable.length / 3)
    const cuts = { easy: winnable[third]!.ease, medium: winnable[2 * third]!.ease }
    const levels = Object.fromEntries(LEVELS.map((level, i) => {
      const bad = game.odds ? game.perLevel / game.odds[level] : 0
      // Cut by the measure alone, so that a deal rated later gets the same level.
      const own = winnable.filter(({ ease }) => i === (ease >= cuts.easy ? 0 : ease >= cuts.medium ? 1 : 2)).map(({ deal }) => deal).sort((a, b) => a - b)
      if (own.length < game.perLevel - bad) throw new Error(`Mode ${mode}, ${level}: only ${own.length} deals`)
      if (unwinnable.length < bad) throw new Error(`Mode ${mode}, ${level}: too few unwinnable deals`)
      return [level, { winnable: gaps(own.slice(0, game.perLevel - bad)), ...(bad && { unwinnable: gaps(unwinnable.splice(0, bad)) }) }]
    }))
    return { cuts, scan, levels }
  }

  const out: Record<number, Awaited<ReturnType<typeof list>>> = {}
  for (const mode of game.modes) out[mode] = await list(mode)
  writeFileSync(`src/app/deals/${name}.json`, JSON.stringify(out) + '\n')
  for (const mode of game.modes) console.log(mode, out[mode]!.scan, out[mode]!.cuts)
  for (const worker of threads) void worker.terminate()
}
