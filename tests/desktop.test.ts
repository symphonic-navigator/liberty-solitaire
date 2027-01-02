import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { artDeco, artDecoBack } from '../src/art/art-deco/cards'
import { KINDS } from '../src/app/games'
import { layOut } from '../src/app/layout'

// The phone has a table of its own. What a desktop shows stays as it is, to the pixel.
const print = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 12)

it('draws the same pictures as before there was a phone layout', () => {
  const keys = ['rays', 'halo', 'rings', 'city', 'body', 'shade', 'light', 'tones', 'hair', 'glow', 'fine', 'etch', 'mark', 'frame', 'edge', 'band', 'label', 'family'] as const
  const arts = (['sun', 'comet', 'moon', 'star'] as const).flatMap((house) => Array.from({ length: 13 }, (_, i) => artDeco(house, i + 1)))
  expect(print([...arts, artDecoBack()].map((art) => keys.map((key) => art[key])))).toMatchInlineSnapshot(`"12fe93095441"`)
})
it.each([[1280, 600], [1920, 960], [1024, 650], [768, 900]])('lays the table of %i x %i as before', (width, height) => {
  const places = KINDS.filter(({ id }) => ['klondike', 'freecell', 'spider'].includes(id)).map(({ board, deal }) => {
    const l = layOut(board, deal(1, 1), width, height)
    return [l.cardWidth, l.cardHeight, l.piles, [...l.cards]]
  })
  expect(print(places)).toMatchSnapshot()
})
