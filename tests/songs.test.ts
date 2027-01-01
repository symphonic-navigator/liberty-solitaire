import { describe, expect, it } from 'vitest'
import { Saves } from '../src/app/saves'
import { APART, inTurns, PLAYING } from '../src/app/songs'
import { randomSource } from '../src/engine/random'

describe('the order of the songs', () => {
  it.each([1, 2, 3, 4, 5])('opens with the first, plays all in each round, and none comes back at once (%i)', (seed) => {
    const next = randomSource(seed)
    const order = inTurns(['a', 'b', 'c', 'd', 'e'], () => next() / 2 ** 32)
    const played = Array.from({ length: 500 }, () => order.next().value)
    expect(played[0]).toBe('a')
    for (let i = 0; i < 500; i += 5) expect(new Set(played.slice(i, i + 5)).size).toBe(5)
    played.forEach((song, i) => expect(played.slice(Math.max(0, i - APART), i)).not.toContain(song))
  })
  it('is not always the same', () => {
    const order = (seed: number) => {
      const next = randomSource(seed)
      const songs = inTurns([1, 2, 3, 4, 5], () => next() / 2 ** 32)
      return Array.from({ length: 10 }, () => songs.next().value).join()
    }
    expect(new Set([1, 2, 3, 4, 5, 6].map(order)).size).toBeGreaterThan(3)
  })
  it('no song is made louder than its file, which could distort', () => {
    for (const { level } of PLAYING) expect(level).toBeLessThanOrEqual(1)
  })
})

describe('the volume of the sounds', () => {
  const read = (settings: object | null) =>
    new Saves({ get: () => settings && JSON.stringify(settings), set: () => {} }).settings('klondike').sounds
  it('is on at first, unless somebody had switched the music off', () => {
    expect(read(null)).toBe(0.6)
    expect(read({ music: true, volume: 0.2 })).toBe(0.6)
    expect(read({ music: false })).toBe(0)
  })
  it('is kept, whatever the music does', () => {
    expect(read({ music: false, sounds: 0.4 })).toBe(0.4)
    expect(read({ sounds: 0 })).toBe(0)
    expect(read({ sounds: 7 })).toBe(0.6)
  })
})
