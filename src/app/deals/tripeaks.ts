import { tripeaks } from '../../rules/tripeaks/rules'
import { easeOf } from '../../solver/tripeaks/player'
import { DealList, type Level } from './list'
import list from './tripeaks.json' with { type: 'json' }

export const tripeaksDeals = new DealList({ 1: list[1].levels })

/** Measures a deal as it was done for the list. */
export function rate(deal: number): Level {
  const ease = easeOf(tripeaks.deal(deal), deal)
  const { cuts } = list[1]
  return ease >= cuts.easy ? 'easy' : ease >= cuts.medium ? 'medium' : 'hard'
}
