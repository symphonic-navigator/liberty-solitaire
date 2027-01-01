import { freecell } from '../../rules/freecell/rules'
import { easeOf } from '../../solver/freecell/player'
import list from './freecell.json' with { type: 'json' }
import { DealList, type Level } from './list'

export const freecellDeals = new DealList({ 1: list[1].levels })

/** Measures a deal as it was done for the list. */
export function rate(deal: number): Level {
  const ease = easeOf(freecell.deal(deal), deal)
  const { cuts } = list[1]
  return ease >= cuts.easy ? 'easy' : ease >= cuts.medium ? 'medium' : 'hard'
}
