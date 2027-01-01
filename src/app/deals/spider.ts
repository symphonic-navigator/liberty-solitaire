import { spider, type Houses } from '../../rules/spider/rules'
import { easeOf } from '../../solver/spider/player'
import { DealList, type Level } from './list'
import list from './spider.json' with { type: 'json' }

export const spiderDeals = new DealList({ 1: list[1].levels, 2: list[2].levels })

/** Measures a deal as it was done for the list. */
export function rate(deal: number, houses: Houses): Level {
  const ease = easeOf(spider.deal(deal, { houses }), houses, deal)
  const { cuts } = list[houses]
  return ease >= cuts.easy ? 'easy' : ease >= cuts.medium ? 'medium' : 'hard'
}
