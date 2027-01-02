// Makes the daily challenges of one game and writes the list that ships with it: pnpm challenges klondike
// Every goal in it is reached by moves that the rules have replayed. The same settings always give the same list.
// NEVER make a list anew once it is published: two friends would play different things on the same day. Only add to its end.
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { randomSource, shuffle } from '../src/engine/random'
import { applySteps, type Move, type Table } from '../src/engine/table'
import type { Draw } from '../src/rules/klondike/rules'
import type { Houses } from '../src/rules/spider/rules'
import { winsOf as winsOfFreecell } from '../src/solver/freecell/player'
import { winsOf as winsOfKlondike } from '../src/solver/player'
import { winsOf as winsOfPyramid } from '../src/solver/pyramid/player'
import { winsOf as winsOfSpider } from '../src/solver/spider/player'
import { winsOf as winsOfTripeaks } from '../src/solver/tripeaks/player'
import { dealOf, DEALS_PER_ENTRY, GOAL_KINDS, type Entry } from '../src/app/challenges/list'
import { progressOf, type Goal } from '../src/app/challenges/goals'
import { LEVELS } from '../src/app/deals/list'
import { kindOf } from '../src/app/games'
import type { GameId } from '../src/app/games/kind'

const ENTRIES = 1000
/** So many wins of the simulated player are needed to say what a limit is worth. */
const ENOUGH = 10

interface Recipe {
  readonly winsOf: (table: Table, deal: number, mode: number) => Move[][]
  readonly limit: number
  readonly parts: readonly number[]
  /** Limits are multiples of this. Short games need finer ones. */
  readonly round: number
  /** So many games the simulated player plays. */
  readonly games: (mode: number) => number
  /** Whether wins are so rare that no limit can be measured. */
  readonly rare: (mode: number, level: number) => boolean
}
const RECIPES: Record<GameId, Recipe> = {
  klondike: {
    winsOf: (table, deal, mode) => winsOfKlondike(table, { draw: mode as Draw }, deal), limit: 200_000, round: 5, games: () => 400,
    parts: [3, 4, 5, 6, 7], rare: (mode, level) => mode === 3 && level === 2,
  },
  freecell: { winsOf: (table, deal) => winsOfFreecell(table, deal), limit: 100_000, round: 5, games: () => 100, parts: [3, 4, 5, 6, 7], rare: () => false },
  spider: { winsOf: (table, deal, mode) => winsOfSpider(table, mode as Houses, deal), limit: 1_000_000, round: 5, games: (mode) => (mode === 1 ? 100 : 60), parts: [2, 3, 4], rare: () => false },
  pyramid: { winsOf: (table, deal) => winsOfPyramid(table, deal), limit: 1_000_000, round: 1, games: () => 200, parts: [3, 4, 5], rare: () => false },
  tripeaks: { winsOf: (table, deal) => winsOfTripeaks(table, deal), limit: 1_000_000, round: 1, games: () => 200, parts: [2], rare: () => false },
}
const id = (isMainThread ? process.argv[2] : workerData) as GameId
const kind = kindOf(id)
const recipe = RECIPES[id]!

interface Wish { readonly mode: number; readonly level: number; readonly goal: number; readonly n: number }

/** What each day asks for. Every combination comes equally often, in an order that looks like chance. */
function wishes(): Wish[] {
  const next = randomSource([...id].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7))
  const all = kind.modes.flatMap((mode) => LEVELS.flatMap((_, level) => GOAL_KINDS.map((_, goal) => ({ mode, level, goal }))))
  const out: Wish[] = []
  while (out.length < ENTRIES) {
    for (const { mode, level, goal } of shuffle(all, next)) {
      const n = recipe.parts[next() % recipe.parts.length]!
      out.push({ mode, level, goal: GOAL_KINDS[goal] === 'moves' && recipe.rare(mode, level) ? 0 : goal, n })
    }
  }
  return out.slice(0, ENTRIES)
}

/** The table after the moves, or null if the rules refuse one of them. */
function replay(table: Table, moves: readonly Move[], mode: number): Table | null {
  for (const move of moves) {
    const steps = kind.steps(table, move, mode)
    if (!steps) return null
    table = applySteps(table, steps)
  }
  return table
}
const wins = (table: Table, moves: readonly Move[], mode: number) => {
  const end = replay(table, moves, mode)
  return !!end && kind.isWon(end)
}

/** Without every move, and every two in a row, that the win doesn't need. */
function shorten(table: Table, moves: readonly Move[], mode: number): Move[] {
  let best = [...moves]
  for (let before = Infinity; best.length < before;) {
    before = best.length
    for (const count of [2, 1]) {
      for (let i = 0; i < best.length; i++) {
        const shorter = best.toSpliced(i, count)
        if (wins(table, shorter, mode)) best = shorter
      }
    }
  }
  return best
}

/** The goal for a deal, or null if the deal can't carry the one that is wished for. */
function goalFor(table: Table, deal: number, { mode, goal, n }: Wish, known: readonly Move[][]): Goal | null {
  const shortest = known.toSorted((a, b) => a.length - b.length)
  const solved = () => {
    const search = kind.searchWin(table, mode, recipe.limit)
    let step = search.next()
    while (!step.done) step = search.next()
    return step.value.answer === 'yes' ? step.value.moves : null
  }
  const name = GOAL_KINDS[goal]!
  if (name === 'moves') {
    if (known.length < ENOUGH) return null
    const median = shortest[shortest.length >> 1]!.length
    const proof = shorten(table, shortest[0]!, mode)
    const most = Math.ceil((proof.length + (median - proof.length) / 3) / recipe.round) * recipe.round
    const wish: Goal = { kind: 'moves', most }
    const end = replay(table, proof, mode)!
    return most < median && progressOf(kind, wish, end, proof.length).reached ? wish : null
  }
  const proof = shortest[0] ?? solved()
  if (!proof) return null
  if (!wins(table, proof, mode)) throw new Error(`Deal ${deal}: these moves don't win`)
  return name === 'win' ? { kind: 'win' } : { kind: 'part', n }
}

const levelOf = (ease: number, { easy, medium }: { easy: number; medium: number }) => (ease >= easy ? 0 : ease >= medium ? 1 : 2)

function entry(index: number, wish: Wish, cuts: { easy: number; medium: number }, games: number): Entry {
  for (let k = 0; k < DEALS_PER_ENTRY; k++) {
    const deal = dealOf(index, k)
    const table = kind.deal(deal, wish.mode)
    const known = recipe.winsOf(table, deal, wish.mode)
    if (levelOf(known.length / games, cuts) !== wish.level) continue
    const goal = goalFor(table, deal, wish, known)
    if (goal) return [k, wish.mode, wish.level, wish.goal, ...(goal.kind === 'moves' ? [goal.most] : goal.kind === 'part' ? [goal.n] : [])]
  }
  throw new Error(`Entry ${index}: no deal fits`)
}

// As the levels were cut for the normal lists, so that "hard" means the same.
const LISTS: Record<GameId, () => Promise<unknown>> = {
  klondike: () => import('../src/app/deals/klondike.json', { with: { type: 'json' } }),
  freecell: () => import('../src/app/deals/freecell.json', { with: { type: 'json' } }),
  spider: () => import('../src/app/deals/spider.json', { with: { type: 'json' } }),
  pyramid: () => import('../src/app/deals/pyramid.json', { with: { type: 'json' } }),
  tripeaks: () => import('../src/app/deals/tripeaks.json', { with: { type: 'json' } }),
}

if (!isMainThread) {
  const list = ((await LISTS[id]!()) as { default: Record<number, { cuts: { easy: number; medium: number } }> }).default
  const all = wishes()
  parentPort!.on('message', (i: number) => parentPort!.postMessage(entry(i, all[i]!, list[all[i]!.mode]!.cuts, recipe.games(all[i]!.mode))))
} else {
  const most = Number(process.argv[3] ?? ENTRIES)
  const out: Entry[] = []
  let next = 0
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    const worker = new Worker(new URL(import.meta.url), { workerData: id })
    while (next < most) {
      const i = next++
      out[i] = await new Promise<Entry>((done, fail) => {
        worker.once('error', fail)
        worker.once('message', (result: Entry) => {
          worker.off('error', fail)
          done(result)
        })
        worker.postMessage(i)
      })
      if (i % 50 === 0) console.log(`${id}: ${i} of ${most}`)
    }
    void worker.terminate()
  }))
  if (most === ENTRIES) writeFileSync(`src/app/challenges/${id}.json`, `[\n${out.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`)
  else console.log(out.map((e) => e.join(' ')).join('\n'))
}
