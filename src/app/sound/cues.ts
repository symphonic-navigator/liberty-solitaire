// Which sounds belong to what just happened on the table. Knows nothing of loudspeakers.
import type { House, Table } from '../../engine/table'
import type { GameState } from '../game'
import { kindOf } from '../games'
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
/** The house of the tower that stands here. */
const houseAt = (table: Table, pile: string): House => table[pile]!.at(-1)!.house

/** Card by card. */
const ripple = (sound: Sound, count: number, at: number, gain = 1): Cue[] =>
  Array.from({ length: count }, (_, i) => ({ sound, at: at + i * RIPPLE, gain: gain * 0.85 ** i }))

export function cuesOf(before: GameState, after: GameState): Cue[] {
  // A new deal has its own sounds, in time with the cards.
  if (before.dealt !== after.dealt || before.game !== after.game || before.lesson?.at !== after.lesson?.at) return []
  const cues = moved(before, after)
  const isDark = ({ lost, phase }: GameState) => lost || phase === 'over'
  if (isDark(after) && !isDark(before)) cues.push({ sound: 'dark' })
  if (after.hint && after.hint !== before.hint) cues.push({ sound: after.hint === 'none' ? 'hint-none' : 'hint' })
  return cues
}

/** Where cards are cleared away: how many went one after the other, without one from the stock between them. */
const runOf = ({ played, at }: GameState['session']) => at - 1 - played.slice(0, at).findLastIndex(({ move }) => move.from === 'stock')

/** In Pyramid the lower card sounds, and then the whole tower. In TriPeaks the notes climb with the run, and a cleared peak rings out. */
function clears({ session: old }: GameState, { game, session: { table, played, at }, session }: GameState): Cue[] {
  const kind = kindOf(game)
  const { move, steps } = played[at - 1]!
  if (kind.board.liftsOff) {
    const cards = table.gone!.slice(old.table.gone!.length).sort((a, b) => a.value - b.value)
    return cards.map(({ house, value }, i) => ({ sound: `tower-${house}-${i === cards.length - 1 ? FULL : value}`, at: LANDS + i * 0.1, gain: 0.8 }))
  }
  const card = table[move.to]!.at(-1)!
  const cues: Cue[] = [
    { sound: `tower-${card.house}-${Math.min(FULL, runOf(session))}`, at: LANDS },
    { sound: 'put', at: LANDS, gain: 0.5 },
  ]
  if (kind.board.pads!.includes(move.from)) cues.push({ sound: `chord-${card.house}`, at: LANDS + 0.1 })
  if (steps.some((s) => s.kind === 'turn')) cues.push({ sound: 'flip', at: LANDS + 0.05, gain: 0.8 })
  return cues
}

function moved(before: GameState, after: GameState): Cue[] {
  const { session: old } = before
  const { game, session, phase } = after
  const kind = kindOf(game)
  const { homes } = kind.board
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
    if (kind.clears) return kind.towers(session.table).map((house, i) => ({ sound: `chord-${house}`, at: i * 0.11, gain: 0.8 }))
    const done = homes.filter((home) => session.table[home]!.length === FULL && old.table[home]!.length < FULL)
    return done.map((home, i) => ({ sound: `chord-${houseAt(session.table, home)}`, at: i * 0.11, gain: 0.8 }))
  }
  const { move, steps } = session.played[session.at - 1]!
  const fast = phase === 'resolving'
  if (move.to === 'stock') return [{ sound: 'riffle', gain: fast ? 0.5 : 1 }]
  const cues: Cue[] = []
  if (move.from === 'stock') cues.push(...ripple('slide', move.count, 0, fast ? 0.4 : 1))
  else if (kind.clears) return clears(before, after)
  else if (homes.includes(move.to)) {
    const house = houseAt(session.table, move.to)
    const floor = session.table[move.to]!.length
    cues.push({ sound: `tower-${house}-${floor}`, at: LANDS })
    if (!fast) cues.push({ sound: 'put', at: LANDS, gain: 0.5 })
    if (floor === FULL) cues.push({ sound: `chord-${house}`, at: LANDS + 0.1 })
  } else cues.push(...ripple('put', move.count, LANDS, fast ? 0.5 : 1))
  // A whole run that left by itself. In Spider that is a finished tower.
  const towers = homes.includes(move.to) ? [] : steps.flatMap((s) => (s.kind === 'move' && homes.includes(s.to) ? [houseAt(session.table, s.to)] : []))
  towers.forEach((house, i) => cues.push({ sound: `chord-${house}`, at: LANDS + 0.12 + i * 0.25 }))
  if (steps.some((s) => s.kind === 'turn')) cues.push({ sound: 'flip', at: LANDS + 0.05, gain: fast ? 0.4 : 0.8 })
  return cues
}
