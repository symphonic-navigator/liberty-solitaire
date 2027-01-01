// Solves and rates deals of FreeCell or Spider and writes the list that ships with the game: pnpm rate:more freecell
// Every deal in it has a win that the rules have replayed. The same settings always give the same list.
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { applySteps, type Move, type Table } from '../src/engine/table'
import { freecell } from '../src/rules/freecell/rules'
import { easeOf as easeOfFreecell } from '../src/solver/freecell/player'
import { solve as solveFreecell } from '../src/solver/freecell/solve'
import { spider, type Houses } from '../src/rules/spider/rules'
import { easeOf as easeOfSpider } from '../src/solver/spider/player'
import { solve as solveSpider } from '../src/solver/spider/solve'

const LEVELS = ['easy', 'medium', 'hard'] as const
const BLOCK = 20

interface Rated {
  readonly modes: readonly number[]
  readonly perLevel: number
  /** So many deals are rated for each mode, from this number on. */
  readonly deals: number
  readonly first: (mode: number) => number
  deal(deal: number, mode: number): Table
  steps: typeof freecell.steps
  isWon(table: Table): boolean
  solve(table: Table, mode: number): readonly Move[] | null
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
}

interface Job { readonly mode: number; readonly from: number }
const game = GAMES[isMainThread ? process.argv[2]! : (workerData as string)]!

/** How easy each deal is, or null where the solver found no win. */
function rate({ mode, from }: Job): (number | null)[] {
  return Array.from({ length: BLOCK }, (_, i) => {
    const table = game.deal(from + i, mode)
    const moves = game.solve(table, mode)
    if (!moves) return null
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
    new Promise<(number | null)[]>((done, fail) => {
      worker.once('error', fail)
      worker.once('message', (result: (number | null)[]) => {
        worker.off('error', fail)
        done(result)
      })
      worker.postMessage(job)
    })
  const gaps = (deals: number[]) => deals.map((deal, i) => deal - (deals[i - 1] ?? 0))

  async function list(mode: number) {
    const winnable: { deal: number; ease: number }[] = []
    let next = 0
    await Promise.all(threads.map(async (worker) => {
      while (next < game.deals) {
        const from = game.first(mode) + next
        next += BLOCK
        const results = await run(worker, { mode, from })
        results.forEach((ease, i) => ease !== null && winnable.push({ deal: from + i, ease }))
        if ((from - game.first(mode)) % 500 === 0) console.log(`mode ${mode}: ${next} deals, ${winnable.length} winnable`)
      }
    }))
    winnable.sort((a, b) => b.ease - a.ease || a.deal - b.deal)
    const third = Math.floor(winnable.length / 3)
    const cuts = { easy: winnable[third]!.ease, medium: winnable[2 * third]!.ease }
    const levels = Object.fromEntries(LEVELS.map((level, i) => {
      // Cut by the measure alone, so that a deal rated later gets the same level.
      const own = winnable.filter(({ ease }) => i === (ease >= cuts.easy ? 0 : ease >= cuts.medium ? 1 : 2)).map(({ deal }) => deal).sort((a, b) => a - b)
      if (own.length < game.perLevel) throw new Error(`Mode ${mode}, ${level}: only ${own.length} deals`)
      return [level, { winnable: gaps(own.slice(0, game.perLevel)) }]
    }))
    return { cuts, scan: { deals: next, winnable: winnable.length }, levels }
  }

  const out: Record<number, Awaited<ReturnType<typeof list>>> = {}
  for (const mode of game.modes) out[mode] = await list(mode)
  writeFileSync(`src/app/deals/${name}.json`, JSON.stringify(out) + '\n')
  for (const mode of game.modes) console.log(mode, out[mode]!.scan, out[mode]!.cuts)
  for (const worker of threads) void worker.terminate()
}
