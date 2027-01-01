import { begin, canRedo, canUndo, play, redo, undo, type Session } from '../engine/session'
import type { Move } from '../engine/table'
import { resolve } from '../rules/klondike/resolve'
import { klondike, type Draw } from '../rules/klondike/rules'
import { easeOf, suggest } from '../solver/player'
import { searchWay, searchWayOn } from '../solver/reveal'
import { searchWin } from '../solver/solve'
import { levelOf, verdictOf, type Choice, type Dealt, type Level } from './deals'
import { EMPTY_RECORD, pointsFor, type GameRecord, type Win } from './record'
import { Saves, type Settings, type Storage } from './saves'

export type { Storage } from './saves'

export interface GameState {
  readonly deal: number
  readonly draw: Draw
  readonly session: Session
  readonly phase: 'playing' | 'resolving' | 'won' | 'over'
  readonly level: Level
  /** Dealt under "solvable deals only". */
  readonly solvable: boolean
  /** Played before, so without points. */
  readonly again: boolean
  /** After giving up: whether this deal could have been won. */
  readonly truth: 'yes' | 'no' | 'unknown' | 'looking' | null
  /** What the player might do next, or that nothing useful is in sight. */
  readonly hint: Move | 'none' | null
  /** The rest of the game, when no decision is left in it. */
  readonly offer: readonly Move[] | null
  /** No sequence of moves can turn over another card or, with every card face up, win. */
  readonly lost: boolean
  readonly record: GameRecord
  readonly settings: Settings
  readonly cannotSave: boolean
  /** Counts the deals, so that the table knows when to deal the cards anew. 0 is a game taken up again. */
  readonly dealt: number
}

interface Needs {
  readonly storage: Storage
  readonly nextDeal: (choice: Choice, seen: ReadonlySet<number>) => Dealt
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
/** For the way that a hint shows when nothing else helps. At most a few seconds, mostly far less. */
const MOST_FOR_WAY = 60_000
/** For a deal that isn't in the list. About two seconds of thinking. */
const MOST_FOR_TRUTH = 300_000

const isSame = (a: Move, b: Move) => a.from === b.from && a.to === b.to && a.count === b.count
const isDraw = (move: Move) => move.from === 'stock' || move.to === 'stock'

/** What a win of this game brings. */
export const gainOf = ({ draw, level, solvable, again }: Pick<GameState, 'draw' | 'level' | 'solvable' | 'again'>) =>
  solvable || again ? 0 : pointsFor(draw, level)

/** The whole game without a screen: the table on the page only shows this state and calls these methods. */
export class Game {
  state: GameState
  private readonly saves: Saves
  private readonly listeners = new Set<() => void>()
  private counted = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private searching: ReturnType<typeof setTimeout> | undefined

  /**
   * The way the hints are leading along: without it, the next hint would undo the detour that the last one began.
   * Empty: the player drew past it, so it has to be found anew. Null: no way is being followed.
   */
  private way: Move[] | null = null

  /** Behind closed doors it starts asleep: another window may be playing. */
  constructor(private readonly needs: Needs, private awake = true) {
    this.saves = new Saves(needs.storage)
    this.state = this.load()
    if (awake) this.begun()
  }

  /** Takes up what is saved now, which another window may have left. */
  wake() {
    this.sleep()
    this.awake = true
    this.state = this.load()
    this.begun()
    for (const listener of this.listeners) listener()
  }

  /** From now on another window plays. This one saves nothing any more. */
  sleep() {
    this.awake = false
    clearTimeout(this.timer)
    clearTimeout(this.searching)
  }

  private load(): GameState {
    const settings = this.saves.settings()
    const record = this.saves.record() ?? EMPTY_RECORD
    const saved = this.saves.game()
    this.counted = saved?.counted ?? false
    this.way = null
    const next = saved
      ? { deal: saved.deal, level: saved.level ?? levelOf(saved.deal, saved.draw), again: saved.again }
      : this.needs.nextDeal(settings, new Set(record.seen))
    const draw = saved?.draw ?? settings.draw
    const session = saved?.session ?? begin(klondike.deal(next.deal, { draw }))
    return {
      ...next, draw, session, record, settings,
      solvable: saved?.solvable ?? settings.solvable,
      phase: 'playing',
      lost: false,
      truth: null,
      hint: null,
      offer: resolve(session.table, { draw }),
      dealt: saved ? 0 : 1,
      cannotSave: false,
    }
  }

  private begun() {
    this.keep()
    this.state = { ...this.state, cannotSave: this.saves.refused }
    this.lookForAWayOn()
    this.rateOldWins()
  }

  /** Wins from before there were levels get theirs, one at a time. That can only add to the score. */
  private rateOldWins() {
    const isOld = (win: Win) => !win.level
    if (!this.state.record.wins.some(isOld)) return
    setTimeout(() => {
      if (!this.awake) return
      const win = this.state.record.wins.find(isOld)
      if (!win) return
      const level = levelOf(win.deal, win.draw)
      const rated = (w: Win) => (w.deal === win.deal && w.draw === win.draw ? { ...w, level } : w)
      this.set({ record: this.saves.changeRecord(this.state.record, (r) => ({ ...r, wins: r.wins.map(rated) })) })
      this.rateOldWins()
    })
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
    if (!this.awake) return
    const { deal, draw, session, phase, level, solvable, again } = this.state
    this.saves.keepGame(phase === 'won' || phase === 'over' ? null : { deal, draw, session, level, solvable, again, counted: this.counted })
  }

  private get options() {
    return { draw: this.state.draw }
  }

  /** Puts a changed session in place, with all that follows from it. */
  private follow(session: Session, phase: GameState['phase'] = 'playing') {
    let { record } = this.state
    const { deal, draw, level, solvable, again } = this.state
    // A deal played once more changes neither score nor statistics.
    if (!this.counted && !again && session.at > 0) {
      this.counted = true
      record = this.saves.changeRecord(record, (r) => ({
        ...r,
        seen: [...r.seen, deal],
        ...(solvable ? { solvablePlayed: r.solvablePlayed + 1 } : { played: r.played + 1 }),
      }))
    }
    if (klondike.isWon(session.table)) {
      if (!again) {
        const win: Win = { deal, draw, at: this.needs.now(), level, ...(solvable && { solvable }) }
        record = this.saves.changeRecord(record, (r) => ({ ...r, won: r.won + (solvable ? 0 : 1), wins: [...r.wins, win] }))
      }
      phase = 'won'
    }
    const lost = phase === 'playing' && this.state.lost
    this.set({ session, phase, record, lost, hint: null, offer: phase === 'playing' ? resolve(session.table, this.options) : null })
    this.lookForAWayOn()
  }

  private lookForAWayOn() {
    clearTimeout(this.searching)
    if (this.state.phase !== 'playing' || this.state.offer) {
      if (this.state.lost) this.set({ lost: false })
      return
    }
    this.search(searchWayOn(this.state.session.table, this.options, MOST_POSITIONS), REST, ({ answer }) => {
      if (this.state.lost !== (answer === 'no')) this.set({ lost: answer === 'no' })
    })
  }

  /** Searches in short portions, so that the page stays quick. Only one search runs at a time. */
  private search<Answer>(search: Generator<void, Answer>, wait: number, done: (answer: Answer) => void) {
    const portion = () => {
      const end = performance.now() + PORTION
      let step = search.next()
      while (!step.done && performance.now() < end) step = search.next()
      if (step.done) done(step.value)
      else this.searching = setTimeout(portion)
    }
    clearTimeout(this.searching)
    this.searching = setTimeout(portion, wait)
  }

  steps(move: Move) {
    return this.state.phase === 'playing' ? klondike.steps(this.state.session.table, move, this.options) : null
  }

  move(move: Move): boolean {
    const steps = this.steps(move)
    if (!steps) return false
    if (this.way?.length && isSame(move, this.way[0]!)) this.way = this.way.length > 1 ? this.way.slice(1) : null
    else this.way = this.way && isDraw(move) ? [] : null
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
    this.way = null
    clearTimeout(this.timer)
    if ((this.state.phase === 'playing' || this.state.phase === 'resolving') && canUndo(this.state.session)) this.follow(undo(this.state.session))
  }

  redo() {
    this.way = null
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
    const { settings, record } = this.state
    this.begin({ draw: settings.draw, solvable: settings.solvable, ...this.needs.nextDeal(settings, new Set(record.seen)) })
  }

  /** The same deal from the start, without points. */
  tryAgain() {
    const { deal, draw, level, solvable } = this.state
    this.begin({ deal, draw, level, solvable, again: true })
  }

  private begin(game: Pick<GameState, 'deal' | 'draw' | 'level' | 'solvable' | 'again'>) {
    clearTimeout(this.timer)
    this.counted = false
    this.way = null
    const session = begin(klondike.deal(game.deal, game))
    const offer = resolve(session.table, game)
    this.set({ ...game, session, offer, phase: 'playing', lost: false, truth: null, hint: null, dealt: this.state.dealt + 1 })
    this.lookForAWayOn()
  }

  /** Ends the game and tells the truth about the deal. */
  giveUp() {
    if (this.state.phase !== 'playing' && this.state.phase !== 'resolving') return
    clearTimeout(this.timer)
    clearTimeout(this.searching)
    const { deal, draw } = this.state
    const table = klondike.deal(deal, { draw })
    // A deal that the simple player wins can be won, whatever the solver would find.
    const truth = verdictOf(deal, draw) ?? (easeOf(table, { draw }, deal) ? 'yes' : null)
    this.set({ phase: 'over', offer: null, hint: null, truth: truth ?? 'looking' })
    if (!truth) this.search(searchWin(table, { draw }, MOST_FOR_TRUTH), 0, ({ answer }) => this.set({ truth: answer }))
  }

  /**
   * Shows the best move by the face-up cards alone. When nothing looks useful and every card of the stock has come up, it
   * looks for a way to turn over another card, which may begin with a card back from a foundation. That uses no hidden card.
   */
  hint() {
    const { session, phase, lost } = this.state
    if (phase !== 'playing') return
    const hint = this.way ? this.way[0] : suggest(session.table) ?? this.drawOn()
    if (hint || lost) return this.set({ hint: hint ?? 'none' })
    this.search(searchWay(session.table, this.options, MOST_FOR_WAY), 0, (way) => {
      this.way = way?.length ? way : null
      this.set({ hint: this.way?.[0] ?? 'none' })
      // The search for a way on may have been cut short by this one.
      this.lookForAWayOn()
    })
  }

  /** To draw makes sense until every card that can come up has come up, since the last move that wasn't a draw. */
  private drawOn(): Move | null {
    const { session } = this.state
    const moves = session.played.slice(0, session.at).map((p) => p.move)
    const turnovers = moves.slice(moves.findLastIndex((move) => !isDraw(move)) + 1).filter((move) => move.to === 'stock').length
    return turnovers > 1 ? null : klondike.drawMove(session.table, this.options)
  }

  change(settings: Partial<Settings>) {
    const next = { ...this.state.settings, ...settings }
    this.saves.keepSettings(next)
    this.set({ settings: next })
  }
}
