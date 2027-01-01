// Which sounds belong to what just happened on the table. Knows nothing of loudspeakers.
import type { House } from '../../engine/table'
import { HOUSES } from '../../rules/klondike/rules'
import type { GameState } from '../game'
import type { Sound } from './synth'

export interface Cue {
  readonly sound: Sound
  /** Seconds from now. */
  readonly at?: number
  /** 1 is the sound as it was made. */
  readonly gain?: number
}

/** A card is nearly there after this time, wherever it comes from. */
const LANDS = 0.06
const RIPPLE = 0.045
const FULL = 13
const isHouse = (pile: string): pile is House => (HOUSES as readonly string[]).includes(pile)

/** Card by card. */
const ripple = (sound: Sound, count: number, at: number, gain = 1): Cue[] =>
  Array.from({ length: count }, (_, i) => ({ sound, at: at + i * RIPPLE, gain: gain * 0.85 ** i }))

export function cuesOf(before: GameState, after: GameState): Cue[] {
  // A new deal has its own sounds, in time with the cards.
  if (before.dealt !== after.dealt) return []
  const cues = moved(before, after)
  const isDark = ({ lost, phase }: GameState) => lost || phase === 'over'
  if (isDark(after) && !isDark(before)) cues.push({ sound: 'dark' })
  if (after.hint && after.hint !== before.hint) cues.push({ sound: after.hint === 'none' ? 'hint-none' : 'hint' })
  return cues
}

function moved({ session: old }: GameState, { session, phase }: GameState): Cue[] {
  if (session === old || session.at === old.at) return []
  // Undo and redo only go through moves already played. They sound like an echo of them.
  if (session.played === old.played) {
    const { move, steps } = session.played[Math.min(session.at, old.at)]!
    if (move.to === 'stock') return [{ sound: 'riffle', gain: 0.5 }]
    if (move.from === 'stock') return [{ sound: 'slide', gain: 0.5 }]
    return [...ripple('put', move.count, 0, 0.5), ...(steps.some((s) => s.kind === 'turn') ? [{ sound: 'flip', at: LANDS, gain: 0.4 } as const] : [])]
  }
  // Another game altogether, which another window left.
  if (old.at && session.played[old.at - 1] !== old.played[old.at - 1]) return []
  // Auto-resolve jumped to its end: each tower that it completed rings out.
  if (session.at > old.at + 1) {
    const done = HOUSES.filter((house) => session.table[house]!.length === FULL && old.table[house]!.length < FULL)
    return done.map((house, i) => ({ sound: `chord-${house}`, at: i * 0.11, gain: 0.8 }))
  }
  const { move, steps } = session.played[session.at - 1]!
  const fast = phase === 'resolving'
  if (move.to === 'stock') return [{ sound: 'riffle', gain: fast ? 0.5 : 1 }]
  if (move.from === 'stock') return ripple('slide', move.count, 0, fast ? 0.4 : 1)
  const cues: Cue[] = []
  if (isHouse(move.to)) {
    const floor = session.table[move.to]!.length
    cues.push({ sound: `tower-${move.to}-${floor}`, at: LANDS })
    if (!fast) cues.push({ sound: 'put', at: LANDS, gain: 0.5 })
    if (floor === FULL) cues.push({ sound: `chord-${move.to}`, at: LANDS + 0.1 })
  } else cues.push(...ripple('put', move.count, LANDS, fast ? 0.5 : 1))
  if (steps.some((s) => s.kind === 'turn')) cues.push({ sound: 'flip', at: LANDS + 0.05, gain: fast ? 0.4 : 0.8 })
  return cues
}
