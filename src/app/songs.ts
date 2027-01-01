import cometClub from './music/comet-club.mp3'
import firstFlight from './music/first-flight.mp3'
import fourTowersFile from './music/four-towers.mp3'
import mezzanineMoon from './music/mezzanine-moon.mp3'
import nightMail from './music/night-mail-to-saturn.mp3'
import velvetOrbit from './music/velvet-orbit.mp3'

export interface Song {
  readonly file: string
  /** Brings all songs to the same loudness. Measured. */
  readonly level: number
  /** The five notes of the towers fit best this many half tones above F. Measured. */
  readonly shift: number
  /** From here on, in seconds, it fades or ends, so the next one may begin. */
  readonly until: number
}

/** The loudness that all songs are brought to, in LUFS. The quietest of them has about this much. */
const QUIET = -15
const level = (loudness: number) => 10 ** ((QUIET - loudness) / 20)

/** The first one opens the evening. */
export const PLAYING: readonly Song[] = [
  { file: firstFlight, level: level(-11.3), shift: 0, until: 112 },
  { file: velvetOrbit, level: level(-14.7), shift: -5, until: 112 },
  { file: nightMail, level: level(-11.1), shift: 0, until: 114 },
  { file: mezzanineMoon, level: level(-15), shift: 0, until: 117.5 },
  { file: cometClub, level: level(-13.6), shift: -5, until: 117.5 },
]

/** For the launch. It may be louder than the others: this is the big moment. */
export const fourTowers: Song = { file: fourTowersFile, level: 0.8, shift: -2, until: Infinity }

/** How many other songs lie at least between a song and its return. */
export const APART = 2

/** One song after the other: the first one first, then round after round in random order. */
export function* inTurns<T>(songs: readonly T[], chance: () => number): Generator<T, never> {
  const first = songs[0]!
  let round = songs.slice(1)
  let last: T[] = [first]
  yield first
  for (;;) {
    while (round.length) {
      // What was heard only just now waits, unless nothing else is left.
      const rested = round.filter((song) => !last.includes(song))
      const from = rested.length ? rested : round
      const song = from[Math.floor(chance() * from.length)]!
      round = round.filter((s) => s !== song)
      last = [...last, song].slice(-APART)
      yield song
    }
    round = [...songs]
  }
}
