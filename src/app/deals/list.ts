export type Level = 'easy' | 'medium' | 'hard'
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard']
export const isLevel = (x: unknown): x is Level => LEVELS.includes(x as Level)

/** What the player wants to play. */
export interface Choice {
  readonly mode: number
  readonly level: Level
  /** Only deals that can be won. */
  readonly solvable: boolean
  /** Klondike for money: any deal at all. */
  readonly vegas?: boolean
}
export interface Dealt {
  readonly deal: number
  readonly level: Level
  /** Brings no points, because it was played before. */
  readonly again: boolean
}

interface Deals { readonly winnable: readonly number[]; readonly unwinnable: readonly number[] }
/** As in the files, which hold the gaps between the numbers. */
type Gaps = Readonly<Record<Level, { readonly winnable: readonly number[]; readonly unwinnable?: readonly number[] }>>

const numbers = (gaps: readonly number[] = []) => {
  let at = 0
  return gaps.map((gap) => (at += gap))
}

/** The deals that ship with one game, rated ahead. */
export class DealList {
  private readonly read = new Map<string, Deals>()

  constructor(private readonly modes: Readonly<Record<number, Gaps>>) {}

  /** Worked out when first needed: nobody plays everything at once. */
  private of(mode: number, level: Level): Deals {
    const name = `${mode} ${level}`
    let deals = this.read.get(name)
    if (!deals) {
      const { winnable, unwinnable } = this.modes[mode]![level]
      this.read.set(name, (deals = { winnable: numbers(winnable), unwinnable: numbers(unwinnable) }))
    }
    return deals
  }

  /** One deal in so many can't be won, counted from the list. Null if there are none of them. */
  oddsOf(mode: number, level: Level): number | null {
    const { winnable, unwinnable } = this.of(mode, level)
    return unwinnable.length ? (winnable.length + unwinnable.length) / unwinnable.length : null
  }

  /**
   * First the kind of deal, with exactly the odds that are shown, then any deal of that kind not played yet.
   * Once a kind has run out, every deal of the level comes without points; otherwise that would give the kind away.
   */
  pick({ mode, level, solvable }: Choice, seen: ReadonlySet<number>, chance: () => number): Dealt {
    const all = this.of(mode, level)
    const odds = solvable ? null : this.oddsOf(mode, level)
    const isNew = (deal: number) => !seen.has(deal)
    const left: Deals = { winnable: all.winnable.filter(isNew), unwinnable: all.unwinnable.filter(isNew) }
    const again = !left.winnable.length || (!!odds && !left.unwinnable.length)
    const from = again ? all : left
    const kind = odds && chance() < 1 / odds ? from.unwinnable : from.winnable
    return { deal: kind[Math.floor(chance() * kind.length)]!, level, again }
  }

  /** Whether the deal can be won, if it is in the list. */
  verdictOf(deal: number, mode: number): 'yes' | 'no' | null {
    for (const level of LEVELS) {
      if (this.of(mode, level).winnable.includes(deal)) return 'yes'
      if (this.of(mode, level).unwinnable.includes(deal)) return 'no'
    }
    return null
  }

  /** The level of a deal, if it is in the list. */
  levelOf(deal: number, mode: number): Level | null {
    return LEVELS.find((level) => {
      const { winnable, unwinnable } = this.of(mode, level)
      return winnable.includes(deal) || unwinnable.includes(deal)
    }) ?? null
  }
}
