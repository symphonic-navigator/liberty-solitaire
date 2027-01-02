import { expect, it } from 'vitest'
import { klondikeKind } from '../src/app/games/klondike'
import { layOut } from '../src/app/layout'
import { meant } from '../src/app/reach'

const deal = klondikeKind.deal(1, 1)
const column = Object.values(deal).flat().slice(0, 5).map((card, i) => ({ ...card, faceUp: i > 0 }))
const table = { ...Object.fromEntries(Object.keys(deal).map((pile) => [pile, []])), column1: column }
const layout = layOut(klondikeKind.board, table, 360, 410, 'upright')
const top = (i: number) => layout.cards.get(column[i]!.id)!.y

it('takes the card under the finger first, then its neighbours', () => {
  expect(meant(column, layout, top(3) + 2)).toEqual([column[3], column[2]])
  expect(meant(column, layout, top(3) - 2)).toEqual([column[2], column[3]])
  expect(meant(column, layout, top(4) + layout.cardHeight - 1)).toEqual([column[4]])
})
it('never means a card that lies face down', () => {
  expect(meant(column, layout, top(0) + 1)).toEqual([column[1]])
})
