import { pyramid } from '../../rules/pyramid/rules'
import { easeOf } from '../../solver/pyramid/player'
import { DealList, type Level } from './list'
import list from './pyramid.json' with { type: 'json' }

export const pyramidDeals = new DealList({ 1: list[1].levels })

/** Measures a deal as it was done for the list. */
export function rate(deal: number): Level {
  const ease = easeOf(pyramid.deal(deal), deal)
  const { cuts } = list[1]
  return ease >= cuts.easy ? 'easy' : ease >= cuts.medium ? 'medium' : 'hard'
}
