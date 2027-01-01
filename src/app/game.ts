import { begin, canRedo, canUndo, play, redo, undo, type Session } from '../engine/session'
import type { Move } from '../engine/table'
import { resolve } from '../rules/klondike/resolve'
import { klondike, type Draw } from '../rules/klondike/rules'
import { searchReveal } from '../solver/reveal'
import { EMPTY_RECORD, type GameRecord } from './record'
import { Saves, type Settings, type Storage } from './saves'

export type { Storage } from './saves'

export interface GameState {
  readonly deal: number
  readonly draw: Draw
  readonly session: Session
  readonly phase: 'playing' | 'resolving' | 'won'
  /** The rest of the game, when no decision is left in it. */
  readonly offer: readonly Move[] | null
  /** No sequence of moves can turn over another card. */
  readonly lost: boolean
  readonly record: GameRecord
  readonly settings: Settings
  readonly cannotSave: boolean
  /** Counts the deals, so that the table knows when to deal the cards anew. 0 is a game taken up again. */
  readonly dealt: number
}

interface Needs {
  readonly storage: Storage
  readonly nextDeal: () => number
  readonly now: () => number
}

/** The beat of auto-resolve, in milliseconds: it starts calmly and gets faster. */
const FIRST_BEAT = 220
const FASTER = 0.94
const LAST_BEAT = 45

/** The search for a way on starts once the player rests, and takes a few milliseconds of each frame. */
const REST = 250
const PORTION = 5
/** Far beyond what nearly every position needs. Beyond it the game stays silent. */
const MOST_POSITIONS = 200_000

/** The whole game without a screen: the table on the page only shows this state and calls these methods. */
export class Game {
  state: GameState
  private readonly saves: Saves
  private readonly listeners = new Set<() => void>()
  private counted: boolean
  private timer: ReturnType<typeof setTimeout> | undefined
  private searching: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly needs: Needs) {
    this.saves = new Saves(needs.storage)
    const settings = this.saves.settings()
    const record = this.saves.record() ?? EMPTY_RECORD
    const saved = this.saves.game()
    this.counted = saved?.counted ?? false
    const deal = saved?.deal ?? needs.nextDeal()
    const draw = saved?.draw ?? settings.draw
    const session = saved?.session ?? begin(klondike.deal(deal, { draw }))
    this.state = {
      deal, draw, session, record, settings,
      phase: 'playing',
      lost: false,
      offer: resolve(session.table, { draw }),
      dealt: saved ? 0 : 1,
      cannotSave: false,
    }
    this.keep()
    this.state = { ...this.state, cannotSave: this.saves.refused }
    this.lookForAWayOn()
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  getState = () => this.state

  private set(change: Partial<GameState>) {
    this.state = { ...this.state, ...change }
    this.keep()
    if (this.saves.refused && !this.state.cannotSave) this.state = { ...this.state, cannotSave: true }
    for (const listener of this.listeners) listener()
  }

  private keep() {
    const { deal, draw, session, phase } = this.state
    this.saves.keepGame(phase === 'won' ? null : { deal, draw, session, counted: this.counted })
  }

  private get options() {
    return { draw: this.state.draw }
  }

  /** Puts a changed session in place, with all that follows from it. */
  private follow(session: Session, phase: GameState['phase'] = 'playing') {
    let { record } = this.state
    if (!this.counted && session.at > 0) {
      this.counted = true
      record = this.saves.changeRecord(record, (r) => ({ ...r, played: r.played + 1 }))
    }
    if (klondike.isWon(session.table)) {
      const { deal, draw } = this.state
      const win = { deal, draw, at: this.needs.now() }
      record = this.saves.changeRecord(record, (r) => ({ ...r, won: r.won + 1, wins: [...r.wins, win] }))
      phase = 'won'
    }
    const lost = phase === 'playing' && this.state.lost
    this.set({ session, phase, record, lost, offer: phase === 'playing' ? resolve(session.table, this.options) : null })
    this.lookForAWayOn()
  }

  private lookForAWayOn() {
    clearTimeout(this.searching)
    if (this.state.phase !== 'playing' || this.state.offer) {
      if (this.state.lost) this.set({ lost: false })
      return
    }
    const search = searchReveal(this.state.session.table, this.options, MOST_POSITIONS)
    const portion = () => {
      const end = performance.now() + PORTION
      let step = search.next()
      while (!step.done && performance.now() < end) step = search.next()
      if (!step.done) this.searching = setTimeout(portion)
      else if (this.state.lost !== (step.value === 'no')) this.set({ lost: step.value === 'no' })
    }
    this.searching = setTimeout(portion, REST)
  }

  steps(move: Move) {
    return this.state.phase === 'playing' ? klondike.steps(this.state.session.table, move, this.options) : null
  }

  move(move: Move): boolean {
    const steps = this.steps(move)
    if (!steps) return false
    this.follow(play(this.state.session, move, steps))
    return true
  }

  draw(): boolean {
    const move = klondike.drawMove(this.state.session.table, this.options)
    return !!move && this.move(move)
  }

  sendHome(pile: string): boolean {
    const move = klondike.homeMove(this.state.session.table, pile, this.options)
    return !!move && this.move(move)
  }

  undo() {
    clearTimeout(this.timer)
    if (this.state.phase !== 'won' && canUndo(this.state.session)) this.follow(undo(this.state.session))
  }

  redo() {
    if (this.state.phase === 'playing' && canRedo(this.state.session)) this.follow(redo(this.state.session))
  }

  /** Plays the offer to the end; called again while it runs, it jumps there. */
  finish() {
    if (this.state.phase === 'resolving') {
      clearTimeout(this.timer)
      let { session } = this.state
      for (const move of resolve(session.table, this.options)!) session = this.played(session, move)
      this.follow(session)
    } else if (this.state.phase === 'playing' && this.state.offer) {
      this.beat([...this.state.offer], FIRST_BEAT)
    }
  }

  private played = (session: Session, move: Move) => play(session, move, klondike.steps(session.table, move, this.options)!)

  private beat(rest: Move[], wait: number) {
    const move = rest.shift()!
    this.follow(this.played(this.state.session, move), 'resolving')
    // Turning the stock is no event, so it gets half a beat.
    const pause = move.to === 'waste' || move.to === 'stock' ? wait / 2 : wait
    if (rest.length) this.timer = setTimeout(() => this.beat(rest, Math.max(LAST_BEAT, wait * FASTER)), pause)
  }

  newDeal() {
    clearTimeout(this.timer)
    this.counted = false
    const { settings, dealt } = this.state
    const deal = this.needs.nextDeal()
    const session = begin(klondike.deal(deal, settings))
    this.set({ deal, draw: settings.draw, session, phase: 'playing', lost: false, offer: resolve(session.table, settings), dealt: dealt + 1 })
    this.lookForAWayOn()
  }

  change(settings: Partial<Settings>) {
    const next = { ...this.state.settings, ...settings }
    this.saves.keepSettings(next)
    this.set({ settings: next })
  }
}
