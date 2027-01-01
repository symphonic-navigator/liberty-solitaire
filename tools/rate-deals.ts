// Solves and rates deals and writes the list that ships with the game: pnpm rate
// Takes about half an hour on four cores. The same settings always give the same list.
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { applySteps } from '../src/engine/table'
import { klondike, type Draw } from '../src/rules/klondike/rules'
import { easeOf } from '../src/solver/player'
import { solve } from '../src/solver/solve'

const PER_LEVEL = 3000
/** One deal in so many can't be won. */
const ODDS = { easy: 20, medium: 10, hard: 5 } as const
const LEVELS = ['easy', 'medium', 'hard'] as const
/** Different numbers for each draw mode, so that nobody meets the same cards in both. */
const FIRST = { 1: 1, 3: 1_000_001 } as const
/** So many deals are rated. After them, more are searched only for unwinnable ones, which are rarer. */
const RATED = 13_000
/** Positions looked at for each deal. Ten times as many would take a day and decide only a few deals more. */
const LIMIT = 200_000
const BLOCK = 50

interface Job { readonly draw: Draw; readonly from: number }
/** Won by the solver: how easy it is. Otherwise the answer. */
type Result = number | 'no' | 'unknown'

function rate({ draw, from }: Job): Result[] {
  return Array.from({ length: BLOCK }, (_, i) => {
    const table = klondike.deal(from + i, { draw })
    const solution = solve(table, { draw }, LIMIT)
    if (solution.answer === 'yes') {
      const end = solution.moves.reduce((at, move) => applySteps(at, klondike.steps(at, move, { draw })!), table)
      if (!klondike.isWon(end)) throw new Error(`Deal ${from + i}: the solver's moves don't win`)
      return easeOf(table, { draw }, from + i)
    }
    if (easeOf(table, { draw }, from + i) > 0 && solution.answer === 'no') throw new Error(`Deal ${from + i} was won, but the solver says no`)
    return solution.answer
  })
}

if (!isMainThread) {
  parentPort!.on('message', (job: Job) => parentPort!.postMessage(rate(job)))
} else {
  const threads = Array.from({ length: availableParallelism() }, () => new Worker(new URL(import.meta.url)))
  const run = (worker: Worker, job: Job) =>
    new Promise<Result[]>((done, fail) => {
      worker.once('error', fail)
      worker.once('message', (result: Result[]) => {
        worker.off('error', fail)
        done(result)
      })
      worker.postMessage(job)
    })

  /** The gaps between the numbers, which are shorter than the numbers themselves. */
  const gaps = (deals: number[]) => deals.toSorted((a, b) => a - b).map((deal, i, all) => deal - (all[i - 1] ?? 0))

  async function list(draw: Draw) {
    const winnable: { deal: number; ease: number }[] = []
    const unwinnable: number[] = []
    const scan = { deals: 0, winnable: 0, unwinnable: 0 }
    const needed = LEVELS.reduce((sum, level) => sum + PER_LEVEL / ODDS[level], 0)
    let next = 0
    const blocks: Result[][] = []
    await Promise.all(threads.map(async (worker) => {
      while (next * BLOCK < RATED || unwinnable.length < needed) {
        const block = next++
        const from = FIRST[draw] + block * BLOCK
        const rated = block * BLOCK < RATED
        const results = await run(worker, { draw, from })
        blocks[block] = results
        results.forEach((result, i) => {
          if (result === 'no') unwinnable.push(from + i)
          if (!rated) return
          scan.deals++
          if (result === 'no') scan.unwinnable++
          if (typeof result === 'number') {
            scan.winnable++
            winnable.push({ deal: from + i, ease: result })
          }
        })
        if (block % 20 === 0) console.log(`draw ${draw}: ${block * BLOCK} deals, ${winnable.length} winnable, ${unwinnable.length} unwinnable`)
      }
    }))
    unwinnable.sort((a, b) => a - b)
    winnable.sort((a, b) => b.ease - a.ease || a.deal - b.deal)
    const third = Math.floor(winnable.length / 3)
    const cuts = { easy: winnable[third]!.ease, medium: winnable[2 * third]!.ease }
    const levels = Object.fromEntries(LEVELS.map((level, i) => {
      const bad = PER_LEVEL / ODDS[level]
      // Cut by the measure alone, so that a deal rated later gets the same level.
      const own = winnable.filter(({ ease }) => i === (ease >= cuts.easy ? 0 : ease >= cuts.medium ? 1 : 2)).map(({ deal }) => deal)
      const good = own.sort((a, b) => a - b).slice(0, PER_LEVEL - bad)
      if (good.length < PER_LEVEL - bad) throw new Error(`Draw ${draw}, ${level}: only ${good.length} winnable deals`)
      return [level, { winnable: gaps(good), unwinnable: gaps(unwinnable.splice(0, bad)) }]
    }))
    return { cuts, scan, levels }
  }

  const out = { 1: await list(1), 3: await list(3) }
  writeFileSync('src/app/deals/klondike.json', JSON.stringify(out) + '\n')
  for (const draw of [1, 3] as const) console.log(draw, out[draw].scan, out[draw].cuts)
  for (const worker of threads) void worker.terminate()
}
