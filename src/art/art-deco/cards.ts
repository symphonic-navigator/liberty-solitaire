// The Art Deco set: a house and a value in, vector shapes out. A card is 200 wide and 300 high.
// Each shape is the `d` of an SVG path, so the same drawing works in SVG and on a canvas.

type House = 'sun' | 'comet' | 'moon' | 'star'
type Point = readonly [number, number]

export const PALETTE = {
  sun: { ground: '#E3AE3B', ink: '#2B1705', dark: '#2B1705', side: '#6A3C0B', win: '#FCE7AE', ray: '#EFC462', tone: '#C07F1E' },
  comet: { ground: '#AE4C25', ink: '#FFEBD8', dark: '#35100A', side: '#702713', win: '#FFC795', ray: '#C2602F', tone: '#DD8350' },
  moon: { ground: '#C3CED6', ink: '#122430', dark: '#122430', side: '#3D5666', win: '#FAFCFD', ray: '#D9E1E7', tone: '#8CA1AF' },
  star: { ground: '#0D525D', ink: '#E0F7F3', dark: '#03222A', side: '#0B3F49', win: '#96E6DA', ray: '#17697A', tone: '#3E9F98' },
  back: { ground: '#5B1732', ink: '#E3AE3B', dark: '#2A0A17', side: '#7D2344', win: '#E3AE3B', ray: '#6A1D3B', tone: '#B98628' },
} as const

const blank = {
  rays: '', halo: '', rings: '', city: '', body: '', shade: '', light: '', tones: '', hair: '', glow: '', fine: '', etch: '',
  mark: '', frame: '', edge: '', band: '',
}
export type CardArt = typeof blank & (typeof PALETTE)[House | 'back'] & {
  label: string
  family: string
  /** Where the label stands, and how large. */
  text: { x: number; y: number; size: number; stroke: number }
  /** The number of a figure, where it counts. */
  count: { text: string; x: number; y: number; size: number } | null
  /** How large the picture is under the header, from the middle of the lower edge. */
  picture: number
}
const PLAIN_TEXT = { x: 12, y: 37, size: 40, stroke: 1.4 }

const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`
const poly = (...points: Point[]) => 'M' + points.map((p) => p.join(' ')).join('L') + 'z'
const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`
const polar = (x: number, y: number, r: number, a: number): Point => [x + r * Math.cos(a), y + r * Math.sin(a)]

/** The sign of a house, around a centre. */
export function sign(house: House, x: number, y: number, r: number): string {
  if (house === 'sun') {
    let d = disc(x, y, r * 0.55)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      d += poly(polar(x, y, r * 0.64, a - 0.17), polar(x, y, r, a), polar(x, y, r * 0.64, a + 0.17))
    }
    return d
  }
  if (house === 'moon') {
    return `M${x + 0.35 * r} ${y - 0.9 * r}A${r} ${r} 0 1 0 ${x + 0.35 * r} ${y + 0.9 * r}A${0.95 * r} ${0.95 * r} 0 0 1 ${x + 0.35 * r} ${y - 0.9 * r}z`
  }
  if (house === 'star') {
    return poly(...Array.from({ length: 16 }, (_, i) => polar(x, y, i % 2 ? r * 0.25 : i % 4 ? r * 0.55 : r, (i * Math.PI) / 8)))
  }
  const cx = x - 0.5 * r
  const cy = y + 0.5 * r
  const k = 0.3 * r
  return (
    disc(cx, cy, 0.44 * r) +
    poly([cx - k, cy - k], [x + r, y - r], [cx + k, cy + k]) +
    poly([cx - k, cy - k], [x + 0.3 * r, y - r], [cx, cy - 0.2 * r]) +
    poly([cx + 0.2 * r, cy], [x + r, y - 0.3 * r], [cx + k, cy + k])
  )
}

function rays(cy: number): string {
  let d = ''
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.25) * Math.PI) / 10
    d += poly([100, cy], polar(100, cy, 330, a), polar(100, cy, 330, a + Math.PI / 20))
  }
  return d
}

/** A skyscraper with as many lit floors as the value. `floors` may be a fraction while it grows. */
function tower(house: House, value: number, floors: number, o: typeof blank) {
  o.halo = sign(house, 100, value === 1 ? 148 : 112, value === 1 ? 84 : 64)
  for (const [x, w, h] of [[10, 18, 58], [28, 14, 84], [42, 16, 46], [142, 14, 52], [156, 18, 92], [174, 16, 66]] as const)
    o.city += rect(x, 290 - h, w, h)
  const { y, w } = storeys(0, floors, o)
  ground(value, o)
  if (value > 1) crown(house, value, y, w / 2 - 4, o)
}

/** The floors from one on up to another. Returns where the next one would stand, and how wide the last one is. */
function storeys(from: number, floors: number, o: typeof blank) {
  let y = 280 - 16 * from
  let w = 104
  for (let i = from; i < floors; i++) {
    w = 104 - 14 * Math.floor(i / 2.5)
    const h = 16 * Math.min(1, floors - i)
    y -= h
    o.body += rect(100 - w / 2, y, w, h)
    o.shade += rect(100, y, w / 2, h)
    if (h < 14) break
    for (let j = 0; j < Math.floor((w / 2 - 8) / 9); j++) o.glow += rect(106 + j * 9, y + 4, 5, 9) + rect(89 - j * 9, y + 4, 5, 9)
  }
  return { y, w }
}

function ground(value: number, o: typeof blank) {
  o.body += rect(26, 280, 148, 10)
  o.shade += rect(100, 280, 74, 10)
  if (value >= 6) {
    o.body += poly([48, 232], [48, 280], [22, 280])
    o.shade += poly([152, 232], [152, 280], [178, 280])
  }
}

export interface TowerPart { readonly house: House; readonly floors: number }
/** One tower of several cards, from the ground up: each brings its floors in its own colours, and the last one the crown. */
export function towerArt(parts: readonly TowerPart[]): (typeof blank & (typeof PALETTE)[House])[] {
  const all = parts.reduce((sum, part) => sum + part.floors, 0)
  let from = 0
  return parts.map(({ house, floors }, i) => {
    const o = { ...blank }
    const { y, w } = storeys(from, from + floors, o)
    if (!i) ground(all, o)
    if (i === parts.length - 1) crown(house, all, y, w / 2 - 4, o)
    from += floors
    return { ...PALETTE[house], ...o }
  })
}

function crown(house: House, value: number, y: number, c: number, o: typeof blank) {
  const s = Math.min(1, 0.45 + value * 0.06)
  const tip = y - 62 * s
  if (house === 'sun') {
    const r = c * 0.95
    o.body += `M${100 - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0z` + poly([95, y - r + 2], [100, tip - 4], [105, y - r + 2])
    for (const q of [0.75, 0.48]) o.fine += `M${100 - r * q} ${y}a${r * q} ${r * q} 0 0 1 ${2 * r * q} 0`
    for (let i = 1; i < 6; i++) {
      const a = Math.PI + (i * Math.PI) / 6
      o.fine += 'M' + polar(100, y, r * 0.48, a).join(' ') + 'L' + polar(100, y, r * 0.75, a).join(' ')
    }
  } else if (house === 'comet') {
    o.body +=
      poly([100 - c, y], [100 - c, y - 8 * s], [100 + c, y - 44 * s], [100 + c, y]) +
      poly([100 + c - 7, y - 38 * s], [100 + c - 2, tip - 6], [100 + c, y - 38 * s])
    for (const q of [6, 13, 20]) o.fine += `M${100 - c + q * 1.2} ${y - 3}L${100 + c - 4} ${y - (38 - q * 1.5) * s}`
  } else if (house === 'moon') {
    const r = c * 0.8
    o.body +=
      rect(100 - c, y - 7, 2 * c, 7) +
      `M${100 - r} ${y - 7}a${r} ${r * 1.05} 0 0 1 ${2 * r} 0z` +
      rect(98.5, tip, 3, y - tip - r) +
      disc(100, tip, 4.5)
    for (const q of [0.35, 0.72])
      o.fine += `M${100 - r * q} ${y - 8}Q${100 - r * q} ${y - r * 0.8} 100 ${y - 7 - r}Q${100 + r * q} ${y - r * 0.8} ${100 + r * q} ${y - 8}`
  } else {
    for (let i = 0; i < 4; i++) o.body += rect(100 - c * (1 - i * 0.24), y - 8 * s * (i + 1), 2 * c * (1 - i * 0.24), 8 * s + 0.5)
    o.body += poly([96, y - 30 * s], [100, tip - 4], [104, y - 30 * s])
    for (let i = 0; i < 3; i++) o.fine += `M${100 - c * (1 - i * 0.24) + 4} ${y - 8 * s * (i + 0.5)}H${100 + c * (1 - i * 0.24) - 4}`
  }
}

function figure(house: House, value: number, o: typeof blank) {
  o.halo = sign(house, 100, 142, house === 'comet' ? 92 : 88)
  o.body = poly([10, 290], [22, 262], [74, 234], [126, 234], [178, 262], [190, 290])
  o.shade = poly([100, 290], [100, 234], [126, 234], [178, 262], [190, 290])
  o.light = 'M84 196v46h16v-46z' + 'M100 108Q68 108 68 130L70 172Q78 206 100 214z'
  o.tones = rect(100, 196, 16, 46) + 'M100 108Q132 108 132 130L130 172Q122 206 100 214z'
  o.etch = 'M74 147Q84 138 95 146L95 181L103 184M126 147Q116 138 105 146'
  const eyes = 'M75 156Q85 148 95 156Q85 161 75 156zM105 156Q115 148 125 156Q115 161 105 156z'
  const lips = 'M89 194L96 190L100 192L104 190L111 194Q100 202 89 194z'
  if (value === 11) {
    // Pilot: wide, a light captain's cap, a flying scarf.
    o.light = 'M80 196v46h20v-46zM100 112H68V178L82 207H100z' + 'M100 109H62L44 90Q58 62 100 60z'
    o.tones = 'M100 196h20v46h-20zM100 112H132V178L118 207H100z' + 'M100 109H138L156 90Q142 62 100 60z'
    o.hair =
      'M62 108H138V124H62zM58 124H142Q132 141 100 141Q68 141 58 124z' + rect(61, 124, 8, 36) + rect(131, 124, 8, 36) + eyes +
      poly([87, 191], [113, 191], [109, 196], [91, 196]) + disc(100, 87, 14) +
      poly([85, 83], [56, 80], [62, 87], [68, 91], [76, 94], [85, 95]) +
      poly([115, 83], [115, 95], [124, 94], [132, 91], [138, 87], [144, 80])
    o.glow =
      sign(house, 100, 87, 10) + poly([72, 220], [128, 220], [134, 242], [66, 242]) +
      poly([126, 224], [186, 200], [176, 218], [188, 226], [130, 242])
    o.etch =
      'M62 109L44 90Q58 62 100 60Q142 62 156 90L138 109M73 148L95 150V180L103 183M127 148L105 150M68 158V178L82 207H118L132 178V158M100 200V207M72 231H130M132 232L172 216'
    o.fine = 'M62 113H138M66 126Q76 137 100 137Q124 137 134 126M40 262L100 290L160 262M58 250L100 272L142 250'
  } else if (value === 12) {
    // Navigator: round, bobbed hair, an orbit around her head.
    o.rings = 'M12 142a88 30 0 1 0 176 0a88 30 0 1 0 -176 0z'
    o.hair = 'M54 196L54 128Q56 80 100 80Q144 80 146 128L146 196L129 190L131 144Q100 126 69 144L71 190z' + eyes + lips
    o.glow =
      sign(house, 100, 102, 15) + poly([62, 202], [67, 213], [62, 226], [57, 213]) + poly([138, 202], [143, 213], [138, 226], [133, 213])
    o.fine = 'M56 118Q76 106 86 104M114 104Q124 106 144 118M72 240Q100 274 128 240M62 243Q100 290 138 243'
  } else {
    // Architect: tall, a skyline as his crown, a stepped beard.
    o.hair =
      rect(60, 86, 15, 44) + rect(75, 66, 15, 62) + rect(90, 57, 20, 73) + rect(110, 66, 15, 62) + rect(125, 86, 15, 44) +
      rect(60, 128, 9, 52) + rect(131, 128, 9, 52) + eyes +
      poly([69, 168], [74, 214], [84, 214], [84, 228], [93, 228], [93, 244], [107, 244], [107, 228], [116, 228], [116, 214], [126, 214], [131, 168], [114, 184], [86, 184])
    for (const [x, top, rows] of [[65, 92, 4], [80, 73, 5], [115, 73, 5], [130, 92, 4]] as const)
      for (let i = 0; i < rows; i++) o.glow += rect(x, top + i * 9, 5, 5)
    for (let i = 0; i < 6; i++) o.glow += rect(94, 63 + i * 9, 4, 5) + rect(102, 63 + i * 9, 4, 5)
    o.glow += lips
    o.fine = 'M80 204V212M90 206V226M100 206V242M110 206V226M120 204V212M24 268L72 244V290M176 268L128 244V290'
  }
}

/** The height of the coloured header on a large card, and of the strip that shows it in a stack. */
const HEADER = 47

/**
 * `numbers`: what Pilot, Navigator and Architect count stands beside their letter, in place of the stripes.
 * `header`: a taller one makes value and sign larger, for small cards. The picture then shrinks towards the lower edge.
 */
export function artDeco(house: House, value: number, floors = value, header = HEADER, numbers = false): CardArt {
  const o = { ...blank }
  const large = header > HEADER
  o.rays = rays(value === 1 ? 148 : value > 10 ? 142 : 112)
  if (value > 10) figure(house, value, o)
  else tower(house, value, floors, o)
  const size = large ? header * 0.94 : 40
  // One to three stripes beside the letter tell the order of the figures.
  const step = large ? header * 0.24 : 9
  for (let i = 0; i < value - 10 && !numbers; i++)
    o.mark += large ? rect(14 + size * 0.84, header * 0.7 - i * step, header * 0.3, header * 0.13) : rect(50, 32 - i * step, 18, 5)
  o.mark += large ? sign(house, 194 - header * 0.38, header * 0.5, header * 0.35) : sign(house, 173, 24, 18)
  o.edge = rect(4.5, 4.5, 191, 291)
  if (!large) o.frame = 'M13 22h174v255h-5v5h-5v5h-154v-5h-5v-5h-5z'
  o.band = rect(0, 0, 200, header)
  const red = house === 'sun' || house === 'comet'
  // Red ends in a zigzag and black in a straight line, so the two differ without colour vision too.
  if (red) for (let i = 0; i < 20; i++) o.band += poly([i * 10, header - 0.5], [i * 10 + 10, header - 0.5], [i * 10 + 5, header + 6])
  return {
    ...PALETTE[house],
    ...o,
    count: numbers && value > 10 ? { text: String(value), x: large ? 12 + size * 0.84 : 52, y: header * (large ? 0.84 : 0.79), size: size * (large ? 0.5 : 0.62) } : null,
    label: value > 10 ? 'PNA'[value - 11]! : String(value),
    text: large ? { x: 9, y: header * 0.84, size, stroke: 2.4 } : PLAIN_TEXT,
    picture: large ? (300 - header + 34) / 300 : 1,
    family: red ? '#C01F1F' : '#0B1116',
  }
}

/** A torch, for Liberty. */
export function artDecoBack(): CardArt {
  const o = { ...blank, rays: rays(112) }
  for (const r of [30, 48, 66, 84, 102, 120])
    o.fine += `M${100 - r} 10a${r} ${r} 0 0 0 ${2 * r} 0` + `M${100 - r} 290a${r} ${r} 0 0 1 ${2 * r} 0`
  o.body = disc(100, 150, 58)
  o.rings = disc(100, 150, 62) + disc(100, 150, 67)
  o.glow =
    poly([92, 158], [108, 158], [103, 198], [97, 198]) + rect(86, 151, 28, 5) +
    'M100 102Q118 126 110 140Q106 148 100 148Q94 148 90 140Q84 128 94 120Q100 114 100 102z'
  o.frame = 'M5 15h5v-5h5v-5h170v5h5v5h5v270h-5v5h-5v5h-170v-5h-5v-5h-5z'
  return { ...PALETTE.back, ...o, label: '', count: null, text: PLAIN_TEXT, picture: 1, family: PALETTE.back.ground }
}
