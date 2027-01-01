import { klondike, type Draw } from '../../rules/klondike/rules'
import { easeOf } from '../../solver/player'
import list from './klondike.json' with { type: 'json' }

export type Level = 'easy' | 'medium' | 'hard'
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard']
export const isLevel = (x: unknown): x is Level => LEVELS.includes(x as Level)

/** What the player wants to play. */
export interface Choice {
  readonly draw: Draw
  readonly level: Level
  /** Only deals that can be won. */
  readonly solvable: boolean
}
export interface Dealt {
  readonly deal: number
  readonly level: Level
  /** Brings no points, because it was played before. */
  readonly again: boolean
}

interface Deals { readonly winnable: readonly number[]; readonly unwinnable: readonly number[] }

/** The file holds the gaps between the numbers. */
const numbers = (gaps: readonly number[]) => {
  let at = 0
  return gaps.map((gap) => (at += gap))
}
const read = (draw: Draw) =>
  Object.fromEntries(LEVELS.map((level) => {
    const { winnable, unwinnable } = list[draw].levels[level]
    return [level, { winnable: numbers(winnable), unwinnable: numbers(unwinnable) }]
  })) as unknown as Record<Level, Deals>

const DEALS: Record<Draw, Record<Level, Deals>> = { 1: read(1), 3: read(3) }

/** One deal in so many can't be won, counted from the list. */
export function oddsOf(draw: Draw, level: Level): number {
  const { winnable, unwinnable } = DEALS[draw][level]
  return (winnable.length + unwinnable.length) / unwinnable.length
}

/**
 * First the kind of deal, with exactly the odds that are shown, then any deal of that kind not played yet.
 * Once a kind has run out, every deal of the level comes without points; otherwise that would give the kind away.
 */
export function pickDeal({ draw, level, solvable }: Choice, seen: ReadonlySet<number>, chance: () => number): Dealt {
  const all = DEALS[draw][level]
  const isNew = (deal: number) => !seen.has(deal)
  const left: Deals = { winnable: all.winnable.filter(isNew), unwinnable: all.unwinnable.filter(isNew) }
  const again = !left.winnable.length || (!solvable && !left.unwinnable.length)
  const from = again ? all : left
  const kind = !solvable && chance() < 1 / oddsOf(draw, level) ? from.unwinnable : from.winnable
  return { deal: kind[Math.floor(chance() * kind.length)]!, level, again }
}

/** Whether the deal can be won, if it is in the list. */
export function verdictOf(deal: number, draw: Draw): 'yes' | 'no' | null {
  for (const level of LEVELS) {
    if (DEALS[draw][level].winnable.includes(deal)) return 'yes'
    if (DEALS[draw][level].unwinnable.includes(deal)) return 'no'
  }
  return null
}

/** Measures a deal as it was done for the list. */
export function rate(deal: number, draw: Draw): Level {
  const ease = easeOf(klondike.deal(deal, { draw }), { draw }, deal)
  const { cuts } = list[draw]
  return ease >= cuts.easy ? 'easy' : ease >= cuts.medium ? 'medium' : 'hard'
}

/** The level of any deal: from the list, or else measured on the spot. */
export function levelOf(deal: number, draw: Draw): Level {
  for (const level of LEVELS) {
    const { winnable, unwinnable } = DEALS[draw][level]
    if (winnable.includes(deal) || unwinnable.includes(deal)) return level
  }
  return rate(deal, draw)
}
