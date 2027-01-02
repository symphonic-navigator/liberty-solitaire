// Finds the level of a deal that isn't in the list. That can take seconds, so it happens beside the game.
import type { GameId } from '../games/kind'
import type { Level } from './list'

export interface Question { readonly game: GameId; readonly deal: number; readonly mode: number }

/** Null where there are no workers: then the level is left out. */
export function measure(question: Question): Promise<Level | null> {
  return new Promise((answer) => {
    try {
      const worker = new Worker(new URL('./measurer.ts', import.meta.url), { type: 'module' })
      const end = (level: Level | null) => { worker.terminate(); answer(level) }
      worker.addEventListener('message', ({ data }: MessageEvent<Level>) => end(data))
      worker.addEventListener('error', (e) => { e.preventDefault(); end(null) })
      worker.postMessage(question)
    } catch {
      answer(null)
    }
  })
}
