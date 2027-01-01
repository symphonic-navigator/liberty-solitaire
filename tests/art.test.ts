import { describe, expect, it } from 'vitest'
import { artDeco, type CardArt } from '../src/art/art-deco/cards'

const windows = (art: CardArt) => (art.glow.match(/M/g) ?? []).length
describe('Art Deco cards', () => {
  it('grow with the value', () => {
    for (let n = 2; n <= 10; n++) expect(windows(artDeco('sun', n))).toBeGreaterThan(windows(artDeco('sun', n - 1)))
  })
  it('show red and black, in colour and in shape', () => {
    expect((['sun', 'comet', 'moon', 'star'] as const).map((h) => artDeco(h, 5).family)).toEqual(['#C01F1F', '#C01F1F', '#0B1116', '#0B1116'])
    expect(artDeco('sun', 5).band.length).toBeGreaterThan(artDeco('moon', 5).band.length)
  })
  it('write 1 to 10, P, N, A', () => {
    expect([1, 10, 11, 12, 13].map((n) => artDeco('star', n).label)).toEqual(['1', '10', 'P', 'N', 'A'])
  })
  it('have no broken shapes', () => {
    for (const h of ['sun', 'comet', 'moon', 'star'] as const)
      for (let n = 1; n <= 13; n++) expect(Object.values(artDeco(h, n)).join()).not.toMatch(/NaN|undefined/)
  })
})
