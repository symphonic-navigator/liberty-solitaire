import { fourTowers, inTurns, PLAYING, type Song } from './songs'

/** Seconds into Four Towers: after the countdown everything lifts off. */
const LIFT_OFF = 72.705

interface Deck {
  readonly song: Song
  readonly audio: HTMLAudioElement
  level: number
  goal: number
  /** Change of the level in a second. */
  speed: number
}

const TICK = 50
/** The next song is loaded this many seconds before its turn. */
const AHEAD = 40

/** Plays and crossfades. Everything here may fail silently: without music the game is still a game. */
export class Jukebox {
  private decks: Deck[] = []
  private on = true
  private volume = 0
  private readonly order: Iterator<Song, never>
  /** Chosen, and loaded shortly before its turn. */
  private next: Song
  private started = false
  /** Another window plays. */
  private asleep = false
  private readonly files = new Map<string, Promise<string>>()

  /** `chance`: from 0 up to, but never, 1. */
  constructor(chance: () => number) {
    this.order = inTurns(PLAYING, chance)
    this.next = this.order.next().value
    document.addEventListener('visibilitychange', () => this.rest())
    setInterval(() => this.tick(), TICK)
    void this.file(this.next)
  }

  /** The whole song in memory, because a launch in the middle of it needs a jump that not every server allows. */
  private file({ file: song }: Song): Promise<string> {
    let file = this.files.get(song)
    if (!file) {
      file = fetch(song).then(async (answer) => {
        if (!answer.ok) throw new Error(String(answer.status))
        return URL.createObjectURL(await answer.blob())
      }).catch(() => song)
      this.files.set(song, file)
    }
    return file
  }

  /** Must be called from a press the first time, or the browser keeps silent. */
  start() {
    this.asleep = false
    this.resume()
    if (this.started) return
    this.started = true
    this.another({ fadeIn: 0.3 })
    void this.file(fourTowers)
  }

  set(on: boolean, volume: number) {
    this.on = on
    this.volume = volume
    this.rest()
  }

  sleep() {
    this.asleep = true
    this.rest()
  }

  /** Worth a try with every press: the browser may have refused to play before the first real one. */
  resume() {
    if (this.started) this.rest()
  }

  private rest() {
    const quiet = !this.on || this.asleep || document.hidden
    for (const { audio } of this.decks) {
      if (quiet) audio.pause()
      else if (audio.paused && !audio.ended) void audio.play().catch(() => {})
    }
  }

  private play(song: Song, { at = 0, fadeIn = 1, fadeOut = 1 }) {
    for (const deck of this.decks) Object.assign(deck, { goal: 0, speed: 1 / fadeOut })
    const audio = new Audio()
    const deck: Deck = { song, audio, level: 0, goal: 1, speed: 1 / fadeIn }
    this.decks.push(deck)
    audio.volume = 0
    const asked = performance.now()
    void this.file(song).then((url) => {
      audio.src = url
      // What loading took is made up for, so that the launch stays on the beat.
      audio.currentTime = at ? at + (performance.now() - asked) / 1000 : 0
      this.rest()
    })
  }

  private tick() {
    for (const deck of this.decks) {
      const step = (deck.speed * TICK) / 1000
      deck.level = deck.goal > deck.level ? Math.min(deck.goal, deck.level + step) : Math.max(deck.goal, deck.level - step)
      // The ear hears loudness in squares, more or less.
      deck.audio.volume = (deck.level * this.volume) ** 2 * deck.song.level
      if (deck.level === 0 && deck.goal === 0) deck.audio.pause()
    }
    this.decks = this.decks.filter((deck) => deck.level > 0 || deck.goal > 0)
    const now = this.decks.at(-1)
    if (!this.started || !now || !now.goal) return
    const left = now.song.until - now.audio.currentTime
    if (left < AHEAD || now.song === fourTowers) void this.file(this.next)
    if (now.audio.ended || left < 0) this.another({ fadeOut: 9 })
  }

  private another(how: { fadeIn?: number; fadeOut?: number }) {
    this.play(this.next, { fadeIn: 2, ...how })
    this.next = this.order.next().value
  }

  /** How far the notes of the towers must move to fit what is playing. */
  get shift(): number {
    return (this.on && this.volume && this.decks.at(-1)?.song.shift) || 0
  }

  /** Four Towers, so that it lifts off in this many seconds. */
  launch(seconds: number) {
    if (this.started) this.play(fourTowers, { at: LIFT_OFF - seconds, fadeIn: 0.4, fadeOut: 0.6 })
  }

  /** Seconds since the music lifted off (below 0 before), or null while it doesn't play. */
  sinceLiftOff(): number | null {
    const now = this.decks.at(-1)
    return now?.song === fourTowers && !now.audio.paused && now.audio.currentTime > 0 ? now.audio.currentTime - LIFT_OFF : null
  }

  /** Back from the sky to the table. */
  land() {
    if (this.decks.at(-1)?.song === fourTowers) this.another({ fadeOut: 2 })
  }
}
