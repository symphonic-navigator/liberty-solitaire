/** Whole numbers from 0 to 2^32 - 1. Never change this: deal numbers would mean other deals. */
export type RandomSource = () => number

/** Mulberry32, seeded with a whole number. */
export function randomSource(seed: number): RandomSource {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return (t ^ (t >>> 14)) >>> 0
  }
}

/** A number from 0 to n - 1, each equally likely. */
function below(n: number, next: RandomSource): number {
  const limit = 2 ** 32 - (2 ** 32 % n)
  let x = next()
  while (x >= limit) x = next()
  return x % n
}

export function shuffle<T>(items: readonly T[], next: RandomSource): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = below(i + 1, next)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}
