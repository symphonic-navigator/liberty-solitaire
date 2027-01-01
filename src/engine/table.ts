export type House = 'sun' | 'comet' | 'moon' | 'star'

export interface Card {
  readonly id: number
  readonly house: House
  readonly value: number
  readonly faceUp: boolean
}

/** Every pile by its name, bottom card first. */
export type Table = Readonly<Record<string, readonly Card[]>>

/** What a player asks for: this many cards from the top of one pile to another. */
export interface Move {
  readonly from: string
  readonly to: string
  readonly count: number
}

/** What really happens. A move becomes one or more steps, and each step can be run backwards. */
export type Step =
  | {
      readonly kind: 'move'
      readonly from: string
      readonly to: string
      readonly count: number
      /** The top card goes first, so the order turns around. */
      readonly reverse?: boolean
      /** All moved cards lay the other way before. */
      readonly turn?: 'up' | 'down'
    }
  | { readonly kind: 'turn'; readonly pile: string; readonly face: 'up' | 'down' }

const facing = (card: Card, face: 'up' | 'down'): Card => ({ ...card, faceUp: face === 'up' })
const other = (face: 'up' | 'down') => (face === 'up' ? 'down' : 'up')

function applyStep(table: Table, step: Step): Table {
  if (step.kind === 'turn') {
    const pile = table[step.pile]
    const top = pile?.at(-1)
    if (!pile || !top) throw new Error(`No card to turn on ${step.pile}`)
    return { ...table, [step.pile]: [...pile.slice(0, -1), facing(top, step.face)] }
  }
  const from = table[step.from]
  const to = table[step.to]
  if (!from || !to || step.count < 1 || step.count > from.length) throw new Error(`Impossible step from ${step.from}`)
  const split = from.length - step.count
  let cards = from.slice(split)
  if (step.reverse) cards.reverse()
  const { turn } = step
  if (turn) cards = cards.map((c) => facing(c, turn))
  return { ...table, [step.from]: from.slice(0, split), [step.to]: [...to, ...cards] }
}

export const applySteps = (table: Table, steps: readonly Step[]): Table => steps.reduce(applyStep, table)

export const invertSteps = (steps: readonly Step[]): Step[] =>
  steps.toReversed().map((step) =>
    step.kind === 'turn'
      ? { ...step, face: other(step.face) }
      : { ...step, from: step.to, to: step.from, ...(step.turn && { turn: other(step.turn) }) },
  )
