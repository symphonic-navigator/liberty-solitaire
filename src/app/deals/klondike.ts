import { klondike, type Draw } from '../../rules/klondike/rules'
import { easeOf } from '../../solver/player'
import list from './klondike.json' with { type: 'json' }
import { DealList, type Level } from './list'

export const klondikeDeals = new DealList({ 1: list[1].levels, 3: list[3].levels })

/** Measures a deal as it was done for the list. */
export function rate(deal: number, draw: Draw): Level {
  const ease = easeOf(klondike.deal(deal, { draw }), { draw }, deal)
  const { cuts } = list[draw]
  return ease >= cuts.easy ? 'easy' : ease >= cuts.medium ? 'medium' : 'hard'
}
