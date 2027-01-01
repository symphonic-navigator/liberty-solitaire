// Every sound of the game, made by code like its cards. Nothing here plays anything: it only computes the samples.
import { randomSource } from '../../engine/random'
import type { House } from '../../engine/table'

/** Samples in a second. */
export const RATE = 44100

export type Sound =
  | 'pick' | 'put' | 'deal' | 'slide' | 'riffle' | 'flip'
  | `tower-${House}-${number}` | `chord-${House}`
  | 'hint' | 'hint-none' | 'dark' | 'bell' | 'doors-open' | 'doors-close' | 'rocket'

/** How many versions there are of the sounds heard most, so that no two in a row are the same. */
export const VERSIONS = 4

type Wave = (t: number) => number

const TAU = 2 * Math.PI
const silence = (seconds: number) => new Float32Array(Math.ceil(seconds * RATE))

function add(into: Float32Array, what: Float32Array, at = 0, gain = 1) {
  const from = Math.round(at * RATE)
  for (let i = 0; i < what.length && from + i < into.length; i++) into[from + i]! += what[i]! * gain
}

function make(seconds: number, wave: Wave): Float32Array {
  const out = silence(seconds)
  for (let i = 0; i < out.length; i++) out[i] = wave(i / RATE)
  return out
}

/** A filter turns its knob only every so many samples. Nobody hears that, and it is far quicker. */
const STEP = 16

/** Keeps what lies around a frequency, which may move. */
function band(input: Float32Array, frequency: Wave, q: number): Float32Array {
  const out = new Float32Array(input.length)
  let low = 0
  let mid = 0
  let g = 0
  for (let i = 0; i < input.length; i++) {
    if (i % STEP === 0) g = Math.tan((Math.PI * Math.min(frequency(i / RATE), RATE * 0.45)) / RATE)
    const high = (input[i]! - low - (g + 1 / q) * mid) / (1 + g * (g + 1 / q))
    out[i] = (g * high + mid) / q
    mid += 2 * g * high
    low += 2 * g * out[i]! * q
  }
  return out
}

/** Keeps what lies below a frequency, which may move. Two of these in a row sound like an old synthesizer. */
function below(input: Float32Array, frequency: Wave, times = 2): Float32Array {
  let out = input
  for (let pass = 0; pass < times; pass++) {
    const next = new Float32Array(out.length)
    let y = 0
    let open = 0
    for (let i = 0; i < out.length; i++) {
      if (i % STEP === 0) open = 1 - Math.exp((-TAU * frequency(i / RATE)) / RATE)
      y += open * (out[i]! - y)
      next[i] = y
    }
    out = next
  }
  return out
}

/** Takes away what is too low for any loudspeaker, and would only eat up its strength. */
const above = (input: Float32Array, frequency: number) => {
  const low = below(input, () => frequency, 1)
  return input.map((x, i) => x - low[i]!)
}

/** Brings the loudest sample to this height, and fades the last moment out so that nothing clicks. */
function finish(samples: Float32Array, peak: number): Float32Array {
  const most = samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0) || 1
  const fade = Math.min(samples.length, Math.round(0.008 * RATE))
  return samples.map((x, i) => ((x * peak) / most) * Math.min(1, (samples.length - 1 - i) / fade))
}

const hiss = (random: () => number, seconds: number) => make(seconds, () => random() * 2 - 1)
/** Rises within `attack`, then falls to a third every `decay` seconds. */
const strike = (attack: number, decay: number): Wave => (t) => (t < 0 ? 0 : Math.min(1, t / attack) * Math.exp(-t / decay))
/** Swells and fades within `long` seconds. */
const swell = (long: number): Wave => (t) => (t < 0 || t > long ? 0 : Math.sin((Math.PI * t) / long) ** 2)
const shape = (samples: Float32Array, level: Wave) => samples.map((x, i) => x * level(i / RATE))

// --- Paper ---

/** A card meets the table: a dry, short rustle, a little wood below it, and the far edge a moment later. */
function snap(random: () => number, bright = 1): Float32Array {
  const out = silence(0.13)
  const colour = (1900 + 500 * random()) * bright
  const paper = (decay: number) => shape(band(hiss(random, 0.08), () => colour, 0.8), strike(0.0008, decay))
  add(out, paper(0.011))
  add(out, paper(0.007), 0.009 + 0.006 * random(), 0.45)
  const wood = 150 + 30 * random()
  add(out, make(0.12, (t) => Math.sin(TAU * wood * t) * strike(0.002, 0.016)(t)), 0, 0.14)
  return out
}

/** Paper glides over paper. */
function rustle(random: () => number, seconds: number, from: number, to: number): Float32Array {
  const rough = below(hiss(random, seconds), () => 90, 1)
  const most = rough.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
  const glide = band(hiss(random, seconds), (t) => from + ((to - from) * t) / seconds, 0.9)
  return shape(glide.map((x, i) => x * (0.55 + (0.45 * rough[i]!) / most)), swell(seconds))
}

function pick(random: () => number) {
  const out = silence(0.1)
  add(out, rustle(random, 0.055, 2400, 4200))
  add(out, snap(random, 1.5), 0.03, 0.35)
  return finish(out, 0.16)
}

function slide(random: () => number) {
  const out = silence(0.26)
  add(out, rustle(random, 0.15, 1800, 3200))
  add(out, snap(random), 0.12, 0.8)
  return finish(out, 0.3)
}

function flip(random: () => number) {
  const out = silence(0.24)
  add(out, rustle(random, 0.075, 1500, 5200), 0, 0.8)
  add(out, snap(random, 1.35), 0.07)
  return finish(out, 0.32)
}

/** The whole pile runs from one thumb into the other hand. */
function riffle(random: () => number) {
  const out = silence(0.55)
  let at = 0
  for (let i = 0; i < 17; i++) {
    add(out, snap(random, 1.2), at, 0.35 + 0.3 * Math.sin((Math.PI * i) / 16))
    at += 0.027 - 0.0009 * i + 0.004 * random()
  }
  add(out, snap(random, 0.8), at + 0.03)
  return finish(out, 0.3)
}

// --- Towers ---

/** F, G, A, C, D: five notes that never quarrel. The player moves them into the key of the song. */
const SCALE = [0, 2, 4, 7, 9]
const F3 = 174.614
/** The note of a floor. The tower's base is 1, its top 13. */
export const pitchOf = (floor: number) => F3 * 2 ** (Math.floor((floor - 1) / 5) + SCALE[(floor - 1) % 5]! / 12)

const TABLE = 2048
/** One turn of a wave, made of its overtones up to where the ear ends, so that nothing folds back into the sound. */
function overtones(f: number, seconds: number, strength: (n: number) => number): Float32Array {
  const wave = new Float32Array(TABLE + 1)
  for (let n = 1; n * f < 9000 && n <= 24; n++) for (let i = 0; i <= TABLE; i++) wave[i]! += strength(n) * Math.sin((TAU * n * i) / TABLE)
  const out = silence(seconds)
  for (let i = 0; i < out.length; i++) {
    const at = ((f * i * TABLE) / RATE) % TABLE
    const left = Math.floor(at)
    out[i] = wave[left]! + (wave[left + 1]! - wave[left]!) * (at - left)
  }
  return out
}

const VOICES: Readonly<Record<House, (f: number, seconds: number) => Float32Array>> = {
  // Warm brass from an old synthesizer: two strings a little apart, and a filter that opens and closes.
  sun: (f, s) => {
    const both = overtones(f * 1.002, s, (n) => 1 / n)
    add(both, overtones(f * 0.998, s, (n) => 1 / n))
    return shape(below(both, (t) => f * (1.5 + 7 * strike(0.03, 0.16)(t))), strike(0.012, s / 4.5))
  },
  // The plucked sequencer: hollow and quick.
  comet: (f, s) => shape(below(overtones(f, s, (n) => (n % 2 ? 1 / n : 0)), (t) => f * (1.2 + 14 * strike(0.001, 0.05)(t))), strike(0.002, s / 5.5)),
  // Glass: a calm tone with a breath of its octave.
  moon: (f, s) => make(s, (t) => (Math.sin(TAU * f * t + 0.6 * strike(0.01, 0.3)(t) * Math.sin(TAU * 2 * f * t)) + 0.25 * Math.sin(TAU * 2.003 * f * t)) * strike(0.02, s / 4.5)(t)),
  // A celesta: small steel bars, struck.
  star: (f, s) => make(s, (t) => Math.sin(TAU * f * t + 1.4 * strike(0.001, 0.07)(t) * Math.sin(TAU * 4 * f * t)) * strike(0.002, s / 5)(t) + 0.16 * Math.sin(TAU * 3.99 * f * t) * strike(0.001, 0.09)(t)),
}

const NOTE = 0.85

/** Two echoes, as if the tone went up between the houses. */
function echo(dry: Float32Array, seconds: number): Float32Array {
  const out = silence(seconds)
  add(out, dry)
  const dull = below(dry, () => 1800, 1)
  add(out, dull, 0.16, 0.28)
  add(out, dull, 0.32, 0.1)
  return out
}

const tower = (house: House, floor: number) => finish(echo(VOICES[house](pitchOf(floor), NOTE), NOTE + 0.3), 0.24)

/** The whole tower at once, from its base to the stars: F with sixth and ninth. */
function chord(house: House) {
  const dry = silence(2.4)
  ;[1, 4, 6, 8, 10, 12].forEach((floor, i) => add(dry, VOICES[house](pitchOf(floor), 2.2 - i * 0.05), i * 0.045, 0.9 ** i))
  return finish(echo(dry, 2.7), 0.36)
}

// --- The house ---

/** A struck bell. Its tones are no multiples of each other, which is what makes it a bell. */
const bellTone = (f: number, seconds: number, decay: number) =>
  make(seconds, (t) => [[1, 1, 1], [2.01, 0.45, 0.6], [2.76, 0.3, 0.4], [5.4, 0.14, 0.15]]
    .reduce((sum, [ratio, amount, long]) => sum + amount! * Math.sin(TAU * f * ratio! * t) * strike(0.001, decay * long!)(t), 0))

function hint() {
  const out = silence(0.9)
  add(out, bellTone(1046.5, 0.5, 0.11))
  add(out, bellTone(1396.9, 0.75, 0.17), 0.11)
  return finish(out, 0.16)
}

const hintNone = () => finish(below(bellTone(293.7, 0.3, 0.05), () => 700), 0.2)

/** The power goes: a low hum that sinks, and its light with it. */
function dark() {
  const long = 1.9
  let turn = 0
  const hum = make(long, (t) => {
    turn += (110 * 0.36 ** ((t / long) ** 1.4)) / RATE
    return [1, 2, 3, 4, 5, 6].reduce((sum, n) => sum + Math.sin(TAU * n * turn) / n, 0)
  })
  return finish(shape(below(hum, (t) => 900 * (1 - t / long) ** 1.5 + 90), (t) => Math.min(1, t / 0.04) * (1 - t / long) ** 0.7), 0.26)
}

const bell = () => finish(bellTone(1396.9, 1.8, 0.42), 0.2)

/** Heavy doors on rollers. */
function doors(random: () => number, long: number, closing: boolean) {
  const out = silence(long + 0.35)
  const level = (t: number) => Math.min(1, t / 0.18) * Math.min(1, Math.max(0, (long - t) / (closing ? 0.05 : 0.3)))
  add(out, shape(below(hiss(random, long), () => 210), level), 0, 3.2)
  add(out, shape(band(hiss(random, long), () => 900, 1.2), level), 0, 0.16)
  // The joints of the rail.
  for (let t = 0.12; t < long - 0.08; t += 0.15) add(out, make(0.1, (x) => Math.sin(TAU * 84 * x) * strike(0.002, 0.022)(x)), t, 0.22)
  add(out, make(0.3, (t) => Math.sin(TAU * (72 - 60 * t) * t) * strike(0.003, 0.07)(t)), long - 0.02, closing ? 1.1 : 0.35)
  return finish(above(out, 45), 0.32)
}

function rocket(random: () => number) {
  const long = 3.4
  const fire = below(hiss(random, long), (t) => 90 + 420 * strike(0.25, 1)(t))
  // The hiss of the jet, for small loudspeakers that know nothing of depth.
  add(fire, shape(band(hiss(random, long), () => 800, 0.7), strike(0.2, 0.8)), 0, 0.09)
  const crackle = below(hiss(random, long), () => 24, 1)
  const most = crackle.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
  return finish(shape(above(fire, 40).map((x, i) => x * (0.7 + (0.5 * crackle[i]!) / most)), (t) => Math.min(1, t / 0.12) * (1 - t / long) ** 1.3), 0.42)
}

/** The samples of a sound, always the same for the same version. */
export function render(sound: Sound, version = 0): Float32Array {
  const next = randomSource(version * 97 + sound.length * 13 + sound.charCodeAt(0))
  const random = () => next() / 2 ** 32
  const [kind, house, floor] = sound.split('-')
  if (kind === 'tower') return tower(house as House, Number(floor))
  if (kind === 'chord') return chord(house as House)
  switch (sound) {
    case 'pick': return pick(random)
    case 'put': return finish(snap(random), 0.36)
    case 'deal': return finish(snap(random, 1.1), 0.16)
    case 'slide': return slide(random)
    case 'riffle': return riffle(random)
    case 'flip': return flip(random)
    case 'hint': return hint()
    case 'hint-none': return hintNone()
    case 'dark': return dark()
    case 'bell': return bell()
    case 'doors-open': return doors(random, 1.1, false)
    case 'doors-close': return doors(random, 0.75, true)
    default: return rocket(random)
  }
}
