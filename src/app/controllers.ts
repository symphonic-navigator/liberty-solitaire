import type { Direction } from './cursor'

/** What both keys and controllers ask for. */
export type Command = Direction | 'press' | 'back' | 'draw' | 'hint' | 'undo' | 'redo' | 'menu' | 'finish' | 'holdFinish' | 'letGo' | 'other'
export type Symbols = 'xbox' | 'playstation' | 'nintendo'

/** What we read of the browser's Gamepad. */
export interface Pad {
  readonly index: number
  readonly id: string
  readonly mapping: string
  readonly connected: boolean
  readonly axes: readonly number[]
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[]
}

const COMMANDS: Readonly<Record<number, Command>> = { 0: 'press', 1: 'back', 2: 'draw', 3: 'hint', 4: 'undo', 5: 'redo', 8: 'holdFinish', 9: 'menu' }
const ARROWS: Readonly<Record<number, Direction>> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' }

/** The stick counts from here on, and until it is back below the second. */
const STICK = { on: 0.5, off: 0.35 }
/** Milliseconds until a held direction repeats, and between repeats. */
const REPEAT = { first: 380, next: 120 }
const HOLD = 500

const symbolsOf = (id: string): Symbols => {
  // Chromium writes "Vendor: 054c", Firefox begins with "054c-".
  const vendor = (/vendor: ([0-9a-f]{4})/i.exec(id) ?? /^([0-9a-f]{1,4})-/i.exec(id))?.[1]?.toLowerCase().padStart(4, '0')
  if (vendor === '054c' || /sony|dualsense|dualshock|playstation/i.test(id)) return 'playstation'
  if (vendor === '057e' || /nintendo|joy-con|switch pro/i.test(id)) return 'nintendo'
  return 'xbox'
}

interface Known {
  readonly id: string
  /** Buttons that were seen at rest. One that hangs from the start never counts. */
  readonly free: Set<number>
  stickFree: boolean
  stick: Direction | null
  /** Did something in the frame before. */
  active: boolean
}

/** Makes commands of what all controllers report in a frame. It asks the browser nothing itself. */
export class Controllers {
  /** Whose buttons to draw, or null without a controller. */
  symbols: Symbols | null = null
  private readonly known = new Map<number, Known>()
  private used: number | null = null
  private down = new Set<number>()
  private direction: Direction | null = null
  private repeatAt = 0
  private finishAt: number | null = null

  read(all: readonly (Pad | null)[], now: number): Command[] {
    const pads = all.filter((pad) => pad !== null && pad.connected) as Pad[]
    for (const [index, { id }] of this.known) if (!pads.some((p) => p.index === index && p.id === id)) this.known.delete(index)
    if (this.used !== null && !this.known.has(this.used)) this.used = null

    const down = new Set<number>()
    const sticks: (Direction | null)[] = []
    const anyStandard = pads.some((p) => p.mapping === 'standard')
    for (const pad of pads) {
      let known = this.known.get(pad.index)
      if (!known) this.known.set(pad.index, (known = { id: pad.id, free: new Set(), stickFree: false, stick: null, active: false }))
      let active = false
      pad.buttons.forEach(({ pressed, value }, i) => {
        if (!pressed && value < 0.5) known.free.add(i)
        else if (known.free.has(i)) {
          down.add(i)
          active = true
        }
      })
      if (!anyStandard || pad.mapping === 'standard') {
        sticks.push(stickOf(pad, known))
        active ||= known.stick !== null
      }
      if (active && !known.active) this.used = pad.index
      known.active = active
    }
    const shown = pads.find((p) => p.index === this.used) ?? pads.find((p) => p.mapping === 'standard') ?? pads[0]
    this.symbols = shown ? symbolsOf(shown.id) : null

    const out: Command[] = []
    for (const button of down) if (!this.down.has(button) && !(button in ARROWS)) out.push(COMMANDS[button] ?? 'other')
    if (down.has(8) && !this.down.has(8)) this.finishAt = now + HOLD
    else if (!down.has(8) && this.down.has(8)) {
      if (this.finishAt !== null) out.push('letGo')
      this.finishAt = null
    } else if (this.finishAt !== null && now >= this.finishAt) {
      out.push('finish')
      this.finishAt = null
    }
    const arrow = Object.keys(ARROWS).map(Number).find((button) => down.has(button))
    const direction = arrow ? ARROWS[arrow]! : sticks.find((s) => s !== null) ?? null
    if (direction && (direction !== this.direction || now >= this.repeatAt)) {
      this.repeatAt = now + (direction === this.direction ? REPEAT.next : REPEAT.first)
      out.push(direction)
    }
    this.direction = direction
    this.down = down
    return out
  }
}

function stickOf({ axes: [x = 0, y = 0] }: Pad, known: Known): Direction | null {
  const far = Math.max(Math.abs(x), Math.abs(y))
  if (far < STICK.off) {
    known.stickFree = true
    known.stick = null
  } else if (known.stickFree && (known.stick || far >= STICK.on)) {
    // On the diagonal it keeps its direction, or a trembling thumb would jump to and fro.
    const wasAcross = known.stick === 'left' || known.stick === 'right'
    const across = Math.abs(x) * (known.stick ? (wasAcross ? 1.3 : 1 / 1.3) : 1) > Math.abs(y)
    known.stick = across ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'
  }
  return known.stick
}
