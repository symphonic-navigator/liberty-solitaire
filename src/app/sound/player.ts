import type { House } from '../../engine/table'
import { HOUSES } from '../../rules/klondike/rules'
import type { Cue } from './cues'
import { RATE, render, VERSIONS, type Sound } from './synth'
import type { Delivery, Order } from './workshop'

/** At the same setting the sounds lie well below the music. Set by Chris's ear. */
const STRENGTH = 0.85
/** A sound that had to wait longer than this for the browser comes too late. Seconds. */
const LATE = 0.15
const VARIED: readonly Sound[] = ['pick', 'put', 'deal', 'slide', 'flip', 'riffle', 'rocket']
const isNote = (sound: Sound) => sound.startsWith('tower') || sound.startsWith('chord')

/** In the order in which a game needs them. */
const ALL: readonly Sound[] = [
  'bell', 'doors-open', 'deal', 'pick', 'put', 'slide', 'flip', 'riffle',
  ...Array.from({ length: 13 }, (_, i) => HOUSES.map((house: House) => `tower-${house}-${i + 1}` as const)).flat(),
  ...HOUSES.map((house: House) => `chord-${house}` as const), 'hint', 'hint-none', 'dark', 'rocket', 'doors-close',
]
const versionsOf = (sound: Sound) => (VARIED.includes(sound) ? VERSIONS : 1)

/** Plays the sounds. Everything here may fail silently: without them the game is still a game. */
export class Sounds {
  private context: AudioContext | undefined
  private out: GainNode | undefined
  private volume = 0
  private awake = false
  private readonly buffers = new Map<string, AudioBuffer>()
  private readonly turns = new Map<Sound, number>()
  /** Asked for before the browser allowed any sound. */
  private waiting: { cue: Cue; asked: number }[] = []
  /** The ticks of a deal that is under way. */
  private dealing: { node: AudioBufferSourceNode; at: number }[] = []

  /** `shift`: how many half tones the towers lie above F, so that they fit the song. */
  constructor(private readonly shift: () => number) {
    document.addEventListener('visibilitychange', () => this.rest())
  }

  /** Best called from a press, or the browser keeps silent. */
  start() {
    this.awake = true
    if (!this.context) {
      try {
        this.context = new AudioContext()
      } catch {
        return
      }
      const limiter = this.context.createDynamicsCompressor()
      limiter.threshold.value = -10
      limiter.ratio.value = 8
      limiter.attack.value = 0.002
      limiter.release.value = 0.12
      this.out = this.context.createGain()
      this.out.connect(limiter).connect(this.context.destination)
      this.context.addEventListener('statechange', () => this.catchUp())
      this.set(this.volume)
      this.makeAhead()
    }
    this.rest()
  }

  sleep() {
    this.awake = false
    this.rest()
  }

  /** From 0 to 1; 0 is off. */
  set(volume: number) {
    this.volume = volume
    // The ear hears loudness in squares, more or less, as with the music.
    if (this.out) this.out.gain.value = volume ** 2 * STRENGTH
    this.rest()
  }

  private get silent() {
    return !this.awake || !this.volume || document.hidden
  }

  /** Worth a try with every press: the browser may have refused before the first real one. */
  rest() {
    if (this.silent) this.waiting = []
    const { context } = this
    if (!context) return
    if (this.silent && context.state === 'running') void context.suspend().catch(() => {})
    else if (!this.silent && context.state !== 'running') void context.resume().catch(() => {})
  }

  play(cues: readonly Cue[]) {
    if (this.silent || !this.context) return
    if (this.context.state === 'running') for (const cue of cues) this.sound(cue)
    else this.waiting.push(...cues.map((cue) => ({ cue, asked: performance.now() })))
  }

  private catchUp() {
    if (this.context?.state !== 'running') return
    const { waiting } = this
    this.waiting = []
    for (const { cue, asked } of waiting) {
      const at = (cue.at ?? 0) - (performance.now() - asked) / 1000
      if (at > -LATE) this.sound({ ...cue, at: Math.max(0, at) })
    }
  }

  private sound({ sound, at = 0, gain = 1 }: Cue) {
    const { context, out } = this
    if (!context || !out) return
    const turn = this.turns.get(sound) ?? 0
    this.turns.set(sound, turn + 1)
    const node = context.createBufferSource()
    node.buffer = this.buffer(sound, turn % versionsOf(sound))
    if (isNote(sound)) node.playbackRate.value = 2 ** (this.shift() / 12)
    const level = context.createGain()
    level.gain.value = gain
    node.connect(level).connect(out)
    const when = context.currentTime + at
    node.start(when)
    if (sound === 'deal') this.dealing.push({ node, at: when })
  }

  /** Somebody plays already, so all cards lie in their places at once. */
  stopDealing() {
    const now = this.context?.currentTime ?? 0
    for (const { node, at } of this.dealing) if (at > now) node.stop()
    this.dealing = []
    this.waiting = this.waiting.filter(({ cue }) => cue.sound !== 'deal')
  }

  private buffer(sound: Sound, version: number): AudioBuffer {
    return this.buffers.get(`${sound} ${version}`) ?? this.keep(sound, version, new Float32Array(render(sound, version)))
  }

  private keep(sound: Sound, version: number, samples: Float32Array<ArrayBuffer>): AudioBuffer {
    const buffer = new AudioBuffer({ length: samples.length, sampleRate: RATE })
    buffer.copyToChannel(samples, 0)
    this.buffers.set(`${sound} ${version}`, buffer)
    return buffer
  }

  /** All sounds are made ahead by a worker. What is needed earlier, or where there are no workers, is made on the spot. */
  private makeAhead() {
    const orders: Order[] = ALL.flatMap((sound) => Array.from({ length: versionsOf(sound) }, (_, version) => ({ sound, version })))
    try {
      const worker = new Worker(new URL('./workshop.ts', import.meta.url), { type: 'module' })
      let left = orders.length
      worker.addEventListener('message', ({ data }: MessageEvent<Delivery>) => {
        this.keep(data.sound, data.version, data.samples)
        if (!--left) worker.terminate()
      })
      worker.addEventListener('error', (e) => e.preventDefault())
      worker.postMessage(orders)
    } catch {
      // Then each sound is made when it is first heard.
    }
  }
}
