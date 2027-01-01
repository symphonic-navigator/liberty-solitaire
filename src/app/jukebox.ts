import firstFlight from './music/first-flight.mp3'
import fourTowers from './music/four-towers.mp3'
import velvetOrbit from './music/velvet-orbit.mp3'

/** Two songs take turns while you play; the third belongs to the launch. */
const PLAYING = [firstFlight, velvetOrbit]
/** Both fade out by themselves from second 111 on, so the next song begins within that fade. */
const NEXT_AT = 112

/** Seconds into Four Towers: after the countdown everything lifts off. */
const LIFT_OFF = 72.705

interface Deck {
  readonly song: string
  readonly audio: HTMLAudioElement
  level: number
  goal: number
  /** Change of the level in a second. */
  speed: number
}

const TICK = 50

/** Plays and crossfades. Everything here may fail silently: without music the game is still a game. */
export class Jukebox {
  private decks: Deck[] = []
  private on = true
  private volume = 0
  private turn = 0
  private started = false
  /** Another window plays. */
  private asleep = false
  private readonly files = new Map<string, Promise<string>>()

  constructor() {
    document.addEventListener('visibilitychange', () => this.rest())
    setInterval(() => this.tick(), TICK)
    void this.file(firstFlight)
  }

  /** The whole song in memory, because a launch in the middle of it needs a jump that not every server allows. */
  private file(song: string): Promise<string> {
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
    this.play(PLAYING[0]!, { fadeIn: 0.3 })
    for (const song of [velvetOrbit, fourTowers]) void this.file(song)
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

  private play(song: string, { at = 0, fadeIn = 1, fadeOut = 1 }) {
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
      deck.audio.volume = (deck.level * this.volume) ** 2
      if (deck.level === 0 && deck.goal === 0) deck.audio.pause()
    }
    this.decks = this.decks.filter((deck) => deck.level > 0 || deck.goal > 0)
    const now = this.decks.at(-1)
    if (this.started && now && now.goal > 0 && (now.audio.ended || (now.song !== fourTowers && now.audio.currentTime > NEXT_AT))) {
      this.another({ fadeOut: 9 })
    }
  }

  private another(how: { fadeOut: number }) {
    this.turn = (this.turn + 1) % PLAYING.length
    this.play(PLAYING[this.turn]!, { fadeIn: 2, ...how })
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
