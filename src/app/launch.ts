// The launch: the four foundation cards grow into posters, the towers ignite one after the other and lift off,
// and the house signs stay as constellations. Everything is a function of the time, so any moment can be drawn.
import { artDeco, PALETTE, sign } from '../art/art-deco/cards'
import { randomSource } from '../engine/random'
import type { House } from '../engine/table'

/** Seconds. */
const GROW = 1.2
const BUILD = 1.9
export const FIRST_IGNITION = 2.1
/** One beat of Four Towers, which has 132 in a minute. */
const BEAT = 60 / 132
/** Four towers ignite on every second beat, eight on every beat. */
const between = (towers: number) => (towers > 4 ? BEAT : 2 * BEAT)
const BURN = 0.6
export const igniteAt = (i: number, towers: number) => FIRST_IGNITION + i * between(towers)
/** When the sky is calm again. */
export const launchLength = (towers: number) => igniteAt(towers - 1, towers) + BURN + 2.9

const NIGHT = '#13060C'
/** The height the poster is drawn in; its width follows from the window. */
const TALL = 900
const FLOORS = 10

export interface Box { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const glide = (x: number) => 1 - (1 - x) ** 4
const lift = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2)

/** The same stars at every moment, and for every window. */
const STARS = Array.from({ length: 8 }, (_, tower) => {
  const next = randomSource(tower + 5)
  const r = () => next() / 2 ** 32
  return Array.from({ length: 26 }, (_, i) => ({ near: i < 12, angle: r() * 2 * Math.PI, far: r(), twinkle: r() * 6 }))
})

export function drawLaunch(c: CanvasRenderingContext2D, t: number, width: number, height: number, houses: readonly House[], cards: readonly Box[]) {
  c.clearRect(0, 0, width, height)
  const grown = lift(part(t, 0, GROW))
  // Eight posters side by side would be mere strips on a phone held upright.
  const rows = houses.length > 4 && width < height * 0.75 ? 2 : 1
  const across = houses.length / rows
  const scale = height / rows / TALL
  const share = 1 / across
  houses.forEach((house, i) => {
    const from = cards[i] ?? { x: width * ((i % across) + 0.5) * share, y: height / 2, width: 0, height: 0 }
    const x = mix(from.x, width * (i % across) * share, grown)
    const y = mix(from.y, (Math.floor(i / across) * height) / rows, grown)
    const w = mix(from.width, width * share, grown)
    const h = mix(from.height, height / rows, grown)
    c.save()
    c.beginPath()
    c.rect(x, y, w, h)
    c.clip()
    c.translate(x, y)
    // While it grows, the poster is drawn small, as on the card.
    const s = mix(Math.max(from.height, 1) / TALL, scale, grown)
    c.scale(s, s)
    poster(c, house, i, igniteAt(i, houses.length), t, w / s, h / s, houses.length === 1)
    c.restore()
  })
}

function poster(c: CanvasRenderingContext2D, house: House, i: number, fire: number, t: number, w: number, h: number, alone: boolean) {
  const colour = PALETTE[house]
  const off = fire + BURN
  const middle = w / 2
  const ground = h - 54
  // A tower that starts alone fills the screen, and its sign hangs behind the spire.
  const size = Math.min(alone ? 2.6 : 1.95, w / 190)
  const flight = 120 * Math.max(0, t - off) ** 2.1
  const night = 0.9 * part(t, off + 0.5, off + 2)
  const sky = lift(part(t, off + 0.8, off + 2))
  const signY = h * 0.3
  const signSize = Math.min(alone ? 190 : 120, w * 0.34)

  const fill = (path: string, style: string) => { c.fillStyle = style; c.fill(new Path2D(path)) }
  const faded = (alpha: number, draw: () => void) => { c.globalAlpha = clamp(alpha); draw(); c.globalAlpha = 1 }

  c.fillStyle = colour.ground
  c.fillRect(0, 0, w, h)
  c.fillStyle = colour.ray
  c.beginPath()
  for (let k = 0; k < 20; k++) {
    const a = 0.08 + t * 0.03 + (k * Math.PI) / 10
    c.moveTo(middle, signY)
    c.lineTo(middle + 1500 * Math.cos(a), signY + 1500 * Math.sin(a))
    c.lineTo(middle + 1500 * Math.cos(a + Math.PI / 20), signY + 1500 * Math.sin(a + Math.PI / 20))
  }
  c.fill()
  faded(night, () => { c.fillStyle = NIGHT; c.fillRect(0, 0, w, h) })
  faded(1 - sky, () => fill(sign(house, middle, signY, signSize), colour.win))
  faded(sky, () => constellation(c, house, i, t, middle, signY, signSize))

  // Searchlights cross behind the finished tower and go out with the ignition.
  faded(0.3 * part(t, GROW, GROW + 0.6) * (1 - part(t, fire, fire + 0.6)), () => {
    c.fillStyle = colour.win
    for (const side of [-1, 1]) {
      const a = side * 0.5 * Math.cos(t * 0.9 + i)
      const foot = middle + side * 75 * size
      c.beginPath()
      c.moveTo(foot, ground)
      c.lineTo(foot + Math.sin(a) * 1000 - 70, ground - 1000)
      c.lineTo(foot + Math.sin(a) * 1000 + 70, ground - 1000)
      c.fill()
    }
  })

  // The foundation card shows an Architect; the poster rebuilds the tower behind him.
  const floors = Math.max(1, FLOORS * glide(part(t, 0.1 + i * 0.1, BUILD)))
  const art = artDeco(house, Math.ceil(floors), floors)
  const onCard = () => { c.translate(middle - 100 * size, ground - 290 * size); c.scale(size, size) }
  c.save()
  onCard()
  faded(0.45, () => fill(art.city, colour.side))
  c.restore()

  if (flight > 0) {
    c.fillStyle = colour.win
    faded(0.5 * (1 - part(t, off + 1.4, off + 2.2)), () => {
      for (const k of [-4, -3, -2, -1, 1, 2, 3, 4])
        c.fillRect(middle + k * 20 * size - 1, ground - flight + 40 + Math.abs(k) * 34, 2, clamp(flight / 500) * 260)
    })
  }
  const burning = part(t, fire, fire + 0.5)
  if (burning > 0) flame(c, middle, ground - 10 * size - flight, size / 1.95, burning * (150 + 190 * part(t, off, off + 1)), colour, t)

  c.save()
  c.translate(0, -flight)
  onCard()
  fill(art.body, colour.dark)
  fill(art.shade, colour.side)
  if (night > 0.3) { c.strokeStyle = colour.tone; c.lineWidth = 0.8; c.stroke(new Path2D(art.body)) }
  fill(art.glow, colour.win)
  c.strokeStyle = colour.win
  c.lineWidth = 1.5
  c.stroke(new Path2D(art.fine))
  c.restore()

  smoke(c, middle, ground, glide(part(t, fire, fire + 1.5)) * (1 - 0.75 * lift(part(t, off + 1, off + 2.9))) * (size / 1.95), colour)
  c.strokeStyle = house === 'sun' || house === 'comet' ? '#C01F1F' : '#0B1116'
  c.lineWidth = 14
  c.strokeRect(7, 7, w - 14, h - 14)
}

type Colour = (typeof PALETTE)[House]

/** Jagged, in three hard steps, and it flickers between two cuts like a printed poster come alive. */
function flame(c: CanvasRenderingContext2D, x: number, y: number, size: number, length: number, colour: Colour, t: number) {
  const other = Math.floor(t * 14) % 2 === 1
  const layers = [[92, 1, colour.tone], [64, 0.78, colour.win], [32, 0.5, '#FFFFFF']] as const
  for (const [width, share, style] of layers) {
    const a = width * size
    const b = length * share * (other ? 1 : 0.9)
    const edge = [[-1, 0], [-0.8, other ? 0.5 : 0.62], [-0.45, 0.42], [-0.25, other ? 0.84 : 0.74], [0, 0.6], [0, 1],
      [0.25, 0.66], [0.45, other ? 0.76 : 0.86], [0.6, 0.42], [0.8, other ? 0.6 : 0.5], [1, 0]] as const
    c.fillStyle = style
    c.beginPath()
    for (const [u, v] of edge) c.lineTo(x + u * a, y + v * b)
    c.fill()
  }
}

/** Concentric arcs, as on an Art Deco frieze. */
function smoke(c: CanvasRenderingContext2D, x: number, y: number, size: number, colour: Colour) {
  if (size <= 0) return
  const puffs = [[1.5, 1], [-1.5, 1], [0.5, 1], [-0.5, 1], [2, 0], [-2, 0], [1, 0], [-1, 0], [0, 0]] as const
  for (const [u, row] of puffs) {
    const r = 96 * size * (1 - row * 0.18)
    for (let ring = 0; ring < 4; ring++) {
      c.fillStyle = ring % 2 ? colour.tone : colour.win
      c.beginPath()
      c.arc(x + u * 104 * size, y + 34 - row * 58 * size, r * (1 - ring * 0.25), 0, 7)
      c.fill()
    }
  }
}

function constellation(c: CanvasRenderingContext2D, house: House, i: number, t: number, x: number, y: number, size: number) {
  c.strokeStyle = PALETTE[house].win
  c.fillStyle = PALETTE[house].win
  c.lineWidth = 2
  c.stroke(new Path2D(sign(house, x, y, size)))
  c.beginPath()
  for (const star of STARS[i]!) {
    const r = star.near ? size * (0.5 + star.far * 0.5) : size * (1.25 + star.far * 2.75)
    const q = (star.near ? 4 : 2.2) * (0.85 + 0.15 * Math.sin(t * 2 + star.twinkle))
    const px = x + Math.cos(star.angle) * r
    const py = y + Math.sin(star.angle) * r
    c.moveTo(px, py - q * 2)
    for (const [u, v] of [[0.5, -0.5], [2, 0], [0.5, 0.5], [0, 2], [-0.5, 0.5], [-2, 0], [-0.5, -0.5]] as const) c.lineTo(px + q * u, py + q * v)
    c.closePath()
  }
  c.fill()
}
