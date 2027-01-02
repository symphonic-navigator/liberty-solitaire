import { begin, canRedo, canUndo, play, redo, undo, type Session } from '../engine/session'
import type { Move, Step, Table } from '../engine/table'
import { challengeOf } from './challenges'
import type { Day } from './challenges/days'
import { progressOf, type Goal, type Progress as GoalProgress } from './challenges/goals'
import { cashOf, homeOf, passesOf, turnsLeft } from '../rules/klondike/vegas'
import type { DealCode } from './codes'
import type { Choice, Dealt, Level } from './deals/list'
import { KINDS, kindOf } from './games'
import { handed, type Board, type GameId, type Kind } from './games/kind'
import { vegasKind } from './games/vegas'
import { mergeRecords, type Progress } from './progress'
import { EMPTY_RECORD, pointsFor, scoreOf, type GameRecord, type Line, type Win } from './record'
import { Saves, type Marks, type SavedChallenge, type SavedGame, type Settings, type Storage } from './saves'
import { isSameGame, mergeVegas, sumOf, type VegasGame } from './vegas'

export type { Storage } from './saves'

export interface GameState {
  readonly game: GameId
  readonly deal: number
  readonly mode: number
  readonly session: Session
  readonly phase: 'playing' | 'resolving' | 'won' | 'over'
  /** Null in a chosen deal until it is measured. */
  readonly level: Level | null
  /** Dealt under "solvable deals only". */
  readonly solvable: boolean
  /** Played before, so without points. */
  readonly again: boolean
  /** Klondike for money, with few passes through the stock. Brings no points. */
  readonly vegas: boolean
  /** The player asked for this very deal, by its number or a link. Without points, and not in the statistics. */
  readonly chosen: boolean
  /** After giving up: whether this deal could have been won. */
  readonly truth: 'yes' | 'no' | 'unknown' | 'looking' | null
  /** What the player might do next, or that nothing useful is in sight. */
  readonly hint: Move | 'none' | null
  /** The rest of the game, when no decision is left in it. */
  readonly offer: readonly Move[] | null
  /** No sequence of moves can turn over another card or, with every card face up, win. */
  readonly lost: boolean
  /** A click on the stock did nothing, because an empty column has to be filled first. */
  readonly blocked: boolean
  /** The tutorial: which of its tables this is, and whether its moves are made. The game behind it waits. */
  readonly lesson: { readonly at: number; readonly done: boolean } | null
  /** A daily challenge lies on the table. The games wait behind it. */
  readonly challenge: {
    readonly day: Day
    readonly goal: Goal
    readonly progress: GoalProgress
    /** The player was told that the goal is reached. */
    readonly told: boolean
    /** A part of the way has just been reached. */
    readonly sign: boolean
  } | null
  /** The challenges done. */
  readonly marks: Marks
  /** The challenge that waits in the calendar, or lies on the table. */
  readonly begun: { readonly day: Day; readonly game: GameId } | null
  /** Of this game. */
  readonly record: GameRecord
  /** The games of Vegas that have ended. */
  readonly vegasGames: readonly VegasGame[]
  /** What the other games have brought. */
  readonly otherScore: number
  readonly settings: Settings
  readonly cannotSave: boolean
  /** Counts the deals, so that the table knows when to deal the cards anew. 0 is a game taken up again. */
  readonly dealt: number
}

interface Needs {
  readonly storage: Storage
  readonly nextDeal: (choice: Choice & { readonly game: GameId }, seen: ReadonlySet<number>) => Dealt
  readonly now: () => number
  /** Finds the level of a chosen deal beside the game. */
  readonly measure?: (question: DealCode) => Promise<Level | null>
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

/** A longer time between two looks at the clock means that the computer slept. */
const LONGEST_LOOK = 5000

/** All empty cells are alike, and so are all empty columns. */
const isLike = (table: Table, a: Move, b: Move) =>
  isSame(a, b) || (isSame(a, { ...b, to: a.to }) && !table[a.to]?.length && !table[b.to]?.length && a.to.slice(0, -1) === b.to.slice(0, -1))
const isSame = (a: Move, b: Move) => a.from === b.from && a.to === b.to && a.count === b.count

/** What a win of this game brings. */
export const gainOf = ({ game, mode, level, solvable, again, vegas }: Pick<GameState, 'game' | 'mode' | 'level' | 'solvable' | 'again' | 'vegas'>) =>
  solvable || again || vegas ? 0 : pointsFor(kindOf(game), mode, level ?? undefined)
/** Across all games. `wins`: of the one on the table. */
export const totalOf = ({ game, record, otherScore }: GameState, wins = record.wins) => otherScore + scoreOf(kindOf(game), wins)

/** The rules as they stand after the moves of this game: in Vegas they say how often the waste can still be turned over. */
export const kindNow = ({ game, mode, vegas, session, lesson }: Pick<GameState, 'game' | 'mode' | 'vegas' | 'session'> & Partial<Pick<GameState, 'lesson'>>): Kind =>
  vegas && !lesson ? vegasKind(turnsOf({ mode, session })) : kindOf(game)
const turnsOf = ({ mode, session }: Pick<GameState, 'mode' | 'session'>) =>
  turnsLeft(mode === 3 ? 3 : 1, session.played.slice(0, session.at).map((p) => p.move))
/** In Vegas: which pass through the stock this is, and how many there are. */
export function passNow(state: Pick<GameState, 'mode' | 'session'>) {
  const all = passesOf(state.mode === 3 ? 3 : 1)
  return { n: all - turnsOf(state), all }
}
/** In dollars, what this game of Vegas has brought so far. Nothing before the first move, or if it was played before. */
export const cashNow = ({ vegas, again, session }: GameState) => (vegas && !again && session.played.length ? cashOf(homeOf(session.table)) : 0)
/** In dollars, all games of Vegas together with the one that is running. */
export const balanceOf = (state: GameState) =>
  sumOf(state.vegasGames) + (state.phase === 'playing' || state.phase === 'resolving' ? cashNow(state) : 0)

/** The whole game without a screen: the table on the page only shows this state and calls these methods. */
export class Game {
  state: GameState
  private readonly saves: Saves
  private readonly listeners = new Set<() => void>()
  private counted = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private searching: ReturnType<typeof setTimeout> | undefined
  /** Milliseconds played so far in this game. Null: it began before there was a clock. */
  private spent: number | null = 0
  /** When the clock was last looked at. */
  private looked = 0

  /**
   * The way the hints are leading along: without it, the next hint would undo the detour that the last one began.
   * Empty: the player drew past it, so it has to be found anew. Null: no way is being followed.
   */
  private way: Move[] | null = null

  /** Behind closed doors it starts asleep: another window may be playing. */
  constructor(private readonly needs: Needs, private awake = true) {
    this.saves = new Saves(needs.storage)
    this.state = this.loadAny()
    if (awake) this.begun()
  }

  /** Takes up what is saved now, which another window may have left. */
  wake() {
    this.sleep()
    this.awake = true
    this.state = this.loadAny()
    this.begun()
    for (const listener of this.listeners) listener()
  }

  /** From now on another window plays. This one saves nothing any more. */
  sleep() {
    this.awake = false
    clearTimeout(this.timer)
    clearTimeout(this.searching)
  }

  get kind(): Kind {
    return kindNow(this.state)
  }

  private loadAny(): GameState {
    const saved = this.saves.challenge()
    if (!saved?.running) return this.load()
    const state = { ...this.load(saved.game), ...this.asChallenge(saved) }
    this.spent = saved.time
    return state
  }

  /** What a challenge changes about the state of its game. It counts like a deal played before: no points, no statistics. */
  private asChallenge({ game, day, session, told }: SavedChallenge) {
    const { deal, mode, level, goal } = challengeOf(day, game)!
    const kind = kindOf(game)
    const progress = progressOf(kind, goal, session.table, session.at)
    return {
      deal, mode, level, session, again: true, solvable: false, chosen: false, vegas: false, offer: kind.finish(session.table, mode),
      challenge: { day, goal, progress, told, sign: false }, begun: { day, game },
    }
  }

  /** Where the piles lie for this player. */
  get board(): Board {
    return handed(this.kind.board, this.state.settings.leftHanded)
  }

  private load(game = this.saves.lastGame()): GameState {
    const kind = kindOf(game)
    const settings = this.saves.settings(game)
    const record = this.saves.record(game) ?? EMPTY_RECORD
    const saved = this.saves.game(game)
    this.counted = saved?.counted ?? false
    this.spent = saved ? saved.time : 0
    this.way = null
    const next = saved
      ? { deal: saved.deal, level: saved.level ?? (saved.chosen ? null : kind.levelOf(saved.deal, saved.mode)), again: saved.again }
      : this.needs.nextDeal({ ...settings, game }, new Set(record.seen))
    const mode = saved?.mode ?? settings.mode
    const session = saved?.session ?? begin(kind.deal(next.deal, mode))
    const begun = this.saves.challenge()
    const vegas = saved?.vegas ?? settings.vegas
    const others = KINDS.filter((other) => other !== kind)
    return {
      game, ...next, mode, vegas, session, record, settings,
      chosen: saved?.chosen ?? false,
      otherScore: others.reduce((sum, other) => sum + scoreOf(other, this.saves.record(other.id)?.wins ?? []), 0),
      vegasGames: this.saves.vegas().games,
      solvable: saved?.solvable ?? (settings.solvable && !vegas),
      phase: 'playing',
      lost: false,
      blocked: false,
      lesson: null,
      challenge: null,
      marks: this.saves.marks(),
      begun: begun && { day: begun.day, game: begun.game },
      truth: null,
      hint: null,
      offer: kindNow({ game, mode, vegas, session }).finish(session.table, mode),
      dealt: saved ? 0 : 1,
      cannotSave: false,
    }
  }

  /** Another game comes on the table, as it was left. This one waits. */
  switchTo(game: GameId) {
    if (game === this.state.game && !this.state.lesson && !this.state.challenge) return
    this.put(game)
  }

  /** Takes up what is saved of a game. */
  private put(game: GameId) {
    clearTimeout(this.timer)
    clearTimeout(this.searching)
    const left = this.saves.challenge()
    if (left?.running) this.saves.keepChallenge(left.session.played.length ? { ...left, running: false } : null)
    const { settings: { mode: _mode, level: _level, solvable: _solvable, vegas: _vegas, taught: _taught, ...shared }, cannotSave } = this.state
    const next = this.load(game)
    // Where nothing can be saved, what was set must not be forgotten.
    const settings = { ...next.settings, ...shared }
    this.saves.keepSettings(game, settings)
    this.set({ ...next, settings, cannotSave })
    this.lookForAWayOn()
    this.measure()
  }

  /** From the tutorial back to the game, which lies there as it was left. */
  stopTeaching() {
    if (!this.state.lesson) return
    const waiting = this.state.challenge && this.saves.challenge()
    if (waiting) this.play(waiting, 0)
    else this.put(this.state.game)
  }

  /** The challenge of a day comes on the table: as it was left, or anew. */
  startChallenge(day: Day, game: GameId, anew = false) {
    const challenge = challengeOf(day, game)
    if (!challenge) return
    const saved = this.saves.challenge()
    if (!anew && saved?.day === day && saved.game === game) return this.play({ ...saved, running: true }, 0)
    this.play({ game, day, session: begin(kindOf(game).deal(challenge.deal, challenge.mode)), running: true, told: false, time: 0 }, this.state.dealt + 1)
  }

  private play(saved: SavedChallenge, dealt: number) {
    clearTimeout(this.timer)
    clearTimeout(this.searching)
    const { settings: { mode: _mode, level: _level, solvable: _solvable, vegas: _vegas, taught: _taught, ...shared }, cannotSave } = this.state
    const next = this.load(saved.game)
    this.spent = saved.time
    this.set({ ...next, settings: { ...next.settings, ...shared }, cannotSave, ...this.asChallenge(saved), dealt })
    this.lookForAWayOn()
  }

  /** Back to the game that waits. The challenge can be taken up again, unless it is over. */
  stopChallenge() {
    if (this.state.challenge) this.put(this.saves.lastGame())
  }

  /** The player has read that a part of the way is done, and plays on. */
  closeSign() {
    const { challenge } = this.state
    if (challenge?.sign) this.set({ challenge: { ...challenge, sign: false } })
  }

  /** The tutorial, from one of its small tables on. After the last one the game goes on. */
  teach(at = 0) {
    const lesson = this.kind.lessons[at]
    if (!lesson) return this.stopTeaching()
    clearTimeout(this.timer)
    clearTimeout(this.searching)
    this.way = null
    this.set({
      lesson: { at, done: false }, session: begin(lesson.table), phase: 'playing',
      offer: null, lost: false, blocked: false, truth: null, hint: null, dealt: 0,
    })
  }

  /** The move that the tutorial waits for. */
  private get lessonMove(): Move | undefined {
    const { lesson, session } = this.state
    return lesson ? this.kind.lessons[lesson.at]!.moves[session.at] : undefined
  }
  /** The same, and for a pair also from its other card. */
  private get lessonMoves(): Move[] {
    const move = this.lessonMove
    if (!move) return []
    const turned = { ...move, from: move.to, to: move.from }
    return this.kind.clears && this.kind.steps(this.state.session.table, turned, this.state.mode) ? [move, turned] : [move]
  }

  /** What can be done now, for whoever wants to offer it. */
  legalMoves(): Move[] {
    const { lesson, session, mode } = this.state
    if (lesson) return this.lessonMoves
    return this.kind.legalMoves(session.table, mode)
  }

  private begun() {
    this.keep()
    this.state = { ...this.state, cannotSave: this.saves.refused }
    this.lookForAWayOn()
    this.rateOldWins()
    this.measure()
  }

  /** Wins from before there were levels get theirs, one at a time. That can only add to the score. */
  private rateOldWins() {
    const isOld = (win: Win) => !win.level
    if (!this.state.record.wins.some(isOld)) return
    const { game } = this.state
    setTimeout(() => {
      if (!this.awake || this.state.game !== game) return
      const win = this.state.record.wins.find(isOld)
      if (!win) return
      const level = this.kind.levelOf(win.deal, win.mode)
      const rated = (w: Win) => (w.deal === win.deal && w.mode === win.mode ? { ...w, level } : w)
      this.set({ record: this.saves.changeRecord(game, this.state.record, (r) => ({ ...r, wins: r.wins.map(rated) })) })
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
    const { game, lesson, challenge, deal, mode, session, phase, level, solvable, again, vegas, chosen } = this.state
    if (!this.awake || lesson) return
    if (challenge) return this.saves.keepChallenge(phase === 'won' ? null : { game, day: challenge.day, session, running: true, told: challenge.told, time: this.spent ?? 0 })
    this.saves.keepGame(game, phase === 'won' || phase === 'over' ? null : { deal, mode, session, ...(level && { level }), solvable, again, vegas, chosen, counted: this.counted, time: this.spent })
  }

  /** How long this game has been played, in milliseconds. Null if nobody knows, because it began before there was a clock. */
  get time(): number | null {
    return this.spent
  }
  /** Lets the clock run on from now. */
  wakeClock() {
    this.looked = this.needs.now()
  }
  /** Called about once a second while somebody can play. The clock starts with the first move. */
  tick() {
    const { phase, session, lesson } = this.state
    const now = this.needs.now()
    const gone = now - this.looked
    this.looked = now
    if (this.spent === null || lesson || !session.played.length || (phase !== 'playing' && phase !== 'resolving')) return
    if (gone > 0 && gone < LONGEST_LOOK) this.spent += gone
  }
  /** The player turns away: keeps the time so far. */
  rest() {
    this.tick()
    this.keep()
  }

  /** Puts a changed session in place, with all that follows from it. */
  private follow(session: Session, phase: GameState['phase'] = 'playing') {
    this.tick()
    let { record } = this.state
    const { game, lesson, deal, mode, level, solvable, again, vegas, chosen } = this.state
    const kind = lesson ? this.kind : kindNow({ game, mode, vegas, session })
    if (lesson) {
      const done = session.at >= kind.lessons[lesson.at]!.moves.length
      return this.set({ session, hint: null, lesson: { ...lesson, done } })
    }
    // A deal played once more changes neither score nor statistics. One that was chosen won't come with points later either.
    if (!this.counted && ((!again && !vegas) || chosen) && session.at > 0) {
      this.counted = true
      record = this.saves.changeRecord(game, record, (r) => ({ ...r, seen: r.seen.includes(deal) ? r.seen : [...r.seen, deal] }))
    }
    if (kind.isWon(session.table)) {
      if (!again && !vegas) {
        const win: Win = { deal, mode, at: this.needs.now(), ...(level && { level }), ...(solvable && { solvable }) }
        record = this.saves.changeRecord(game, record, (r) => ({ ...r, wins: [...r.wins, win] }))
        record = this.writeLine(record, true, 'yes', session.at)
      }
      phase = 'won'
    }
    const vegasGames = phase === 'won' ? this.cashOut(session) : this.state.vegasGames
    const lost = phase === 'playing' && this.state.lost
    this.set({ ...this.followChallenge(session, phase), session, phase, record, vegasGames, lost, blocked: false, hint: null, offer: phase === 'playing' ? kind.finish(session.table, mode) : null })
    this.lookForAWayOn()
  }

  private followChallenge(session: Session, phase: GameState['phase']): Partial<GameState> {
    const { challenge, game } = this.state
    if (!challenge) return {}
    const progress = progressOf(this.kind, challenge.goal, session.table, session.at)
    if (!progress.reached || challenge.told) {
      return { challenge: { ...challenge, progress, sign: false }, ...(phase === 'won' && { begun: null }) }
    }
    // A win has a sign of its own, and while the game finishes by itself one is on its way.
    const challenged = { ...challenge, progress, told: true, sign: phase === 'playing' }
    return { challenge: challenged, marks: this.saves.addMarks({ [game]: [challenge.day] }), ...(phase === 'won' && { begun: null }) }
  }

  /** A game of Vegas ends, and what it brought goes into the balance. */
  private cashOut(session = this.state.session): readonly VegasGame[] {
    const { vegas, again, deal, mode, vegasGames } = this.state
    if (!vegas || again || !session.played.length) return vegasGames
    const ended = { deal, mode, home: homeOf(session.table), at: this.needs.now() }
    return this.saves.changeVegas((now) => ({ ...now, games: [...now.games, ended] })).games
  }

  /** The balance starts anew. A game that is running goes on. */
  resetVegas() {
    this.set({ vegasGames: this.saves.changeVegas(() => ({ since: this.needs.now(), games: [] })).games })
  }

  /** A game is over. One that began before there were lines is counted as it was then. */
  private writeLine(record: GameRecord, won: boolean, winnable: Line['winnable'], moves = this.state.session.at): GameRecord {
    const { game, deal, mode, level, solvable, again } = this.state
    const time = this.spent
    if (!this.counted || again || !level) return record
    if (time === null) return won && !solvable ? this.saves.changeRecord(game, record, (r) => ({ ...r, won: Math.min(r.played, r.won + 1) })) : record
    const line: Line = { deal, mode, level, at: this.needs.now(), won, winnable, time, moves, ...(solvable && { solvable }) }
    return this.saves.changeRecord(game, record, (r) => ({ ...r, lines: [...r.lines, line] }))
  }

  /** The statistics of a game begin at zero. Score and deals already played stay. */
  countAnew(game = this.state.game) {
    const since = this.needs.now()
    const record = this.saves.changeRecord(game, this.recordOf(game), (r) => ({ ...r, played: 0, won: 0, solvablePlayed: 0, lines: [], since }))
    // Drawn anew either way, because the page may show another game than the table.
    this.set(game === this.state.game ? { record } : {})
  }

  recordOf(game: GameId): GameRecord {
    return game === this.state.game ? this.state.record : this.saves.record(game) ?? EMPTY_RECORD
  }

  private lookForAWayOn() {
    clearTimeout(this.searching)
    const { challenge } = this.state
    // A part of the way may still be within reach when the win is not.
    const isPart = challenge?.goal.kind === 'part' && !challenge.progress.reached
    if (this.state.phase !== 'playing' || this.state.offer || this.state.lesson || isPart) {
      if (this.state.lost) this.set({ lost: false })
      return
    }
    this.search(this.kind.searchWayOn(this.state.session.table, this.state.mode, MOST_POSITIONS), REST, ({ answer }) => {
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

  steps(move: Move): Step[] | null {
    const { phase, lesson, session, mode } = this.state
    if (phase !== 'playing' || (lesson && !this.lessonMoves.some((own) => isLike(session.table, move, own)))) return null
    return this.kind.steps(session.table, move, mode)
  }

  move(move: Move): boolean {
    const steps = this.steps(move)
    if (!steps) return false
    if (this.way?.length && isSame(move, this.way[0]!)) this.way = this.way.length > 1 ? this.way.slice(1) : null
    else this.way = this.way && this.kind.isPass(move) ? [] : null
    this.follow(play(this.state.session, move, steps))
    return true
  }

  draw(): boolean {
    const { table } = this.state.session
    const move = this.kind.stockMove(table, this.state.mode)
    if (move) return this.move(move)
    if (this.state.phase === 'playing' && table.stock?.length) this.set({ blocked: true })
    return false
  }

  /** A double click on a card that has `count - 1` others on it. */
  quickMove(pile: string, count: number): boolean {
    const move = this.kind.quickMove(this.state.session.table, pile, count, this.state.mode)
    return !!move && this.move(move)
  }

  undo() {
    this.way = null
    clearTimeout(this.timer)
    if ((this.state.phase === 'playing' || this.state.phase === 'resolving') && canUndo(this.state.session)) this.follow(undo(this.state.session))
  }

  /** Takes back every move. It is still the same game, and all of it can be played again with Redo. */
  startOver() {
    this.way = null
    clearTimeout(this.timer)
    let { session } = this.state
    if ((this.state.phase !== 'playing' && this.state.phase !== 'resolving') || !canUndo(session)) return
    while (canUndo(session)) session = undo(session)
    this.follow(session)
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
      for (const move of this.kind.finish(session.table, this.state.mode)!) session = this.played(session, move)
      this.follow(session)
    } else if (this.state.phase === 'playing' && this.state.offer) {
      this.beat([...this.state.offer], FIRST_BEAT)
    }
  }

  private played = (session: Session, move: Move) => play(session, move, this.kind.steps(session.table, move, this.state.mode)!)

  private beat(rest: Move[], wait: number) {
    const move = rest.shift()!
    this.follow(this.played(this.state.session, move), 'resolving')
    // Turning the stock is no event, so it gets half a beat.
    const pause = this.kind.isPass(move) ? wait / 2 : wait
    if (rest.length) this.timer = setTimeout(() => this.beat(rest, Math.max(LAST_BEAT, wait * FASTER)), pause)
  }

  newDeal() {
    if (this.state.challenge) return this.stopChallenge()
    const { game, settings, phase, deal, mode, vegas } = this.state
    const record = vegas || phase === 'won' || phase === 'over' ? this.state.record : this.writeLine(this.state.record, false, this.kind.verdictOf(deal, mode) ?? 'unknown')
    this.state = { ...this.state, record }
    this.begin({ mode: settings.mode, solvable: settings.solvable && !settings.vegas, vegas: settings.vegas, chosen: false, ...this.needs.nextDeal({ ...settings, game }, new Set(record.seen)) })
  }

  /** The same deal from the start, without points. */
  tryAgain() {
    const { challenge, game } = this.state
    if (challenge) return this.startChallenge(challenge.day, game, true)
    const { deal, mode, level, solvable, vegas, chosen } = this.state
    this.begin({ deal, mode, level, solvable, vegas, chosen, again: true })
    this.measure()
  }

  /** A deal that the player asked for. What was on the table before is not asked about here. */
  playDeal({ game, mode, deal, vegas = false }: DealCode) {
    this.switchTo(game)
    this.begin({ deal, mode, level: null, solvable: false, vegas, chosen: true, again: true })
    this.measure()
  }

  /** The level of a chosen deal is not known at first. */
  private measure() {
    const { chosen, level, game, mode, deal, vegas } = this.state
    if (!chosen || level || vegas) return
    void this.needs.measure?.({ game, mode, deal }).then((level) => {
      const now = this.state
      if (level && this.awake && now.chosen && now.game === game && now.mode === mode && now.deal === deal) this.set({ level })
    })
  }

  /** Whether a game was begun that is not finished yet. */
  isRunning(game = this.state.game): boolean {
    if (game !== this.state.game) return !!this.saves.game(game)?.session.played.length
    const { phase, session, lesson, challenge } = this.state
    return lesson || challenge ? !!this.saves.game(game)?.session.played.length : (phase === 'playing' || phase === 'resolving') && session.played.length > 0
  }

  /** Everything that is worth keeping. */
  progress(): Progress {
    this.rest()
    const records: { [id in GameId]?: GameRecord } = {}
    const games: { [id in GameId]?: SavedGame } = {}
    for (const { id } of KINDS) {
      const record = this.recordOf(id)
      if (record !== EMPTY_RECORD) records[id] = record
      const saved = this.saves.game(id)
      if (saved?.session.played.length) games[id] = saved
    }
    return { savedAt: this.needs.now(), records, games, vegas: this.saves.vegas(), marks: this.saves.marks() }
  }

  /** Adds what was kept elsewhere. Nothing that is here gets lost, and the same twice changes nothing. */
  addProgress({ records, games, vegas, marks }: Progress) {
    this.rest()
    this.saves.addMarks(marks)
    const mineInVegas = this.saves.changeVegas((now) => mergeVegas(now, vegas))
    for (const { id } of KINDS) {
      const mine = this.recordOf(id)
      const saved = games[id]
      // A deal that was begun here goes on here, or was finished.
      const isOver = saved?.vegas ? mineInVegas.games.some((game) => isSameGame(game, saved)) : false
      const takes = saved && !isOver && !this.isRunning(id) && !mine.seen.includes(saved.deal)
      const theirs = records[id]
      if (theirs) this.saves.changeRecord(id, mine, (now) => mergeRecords(now, theirs))
      if (takes) this.saves.keepGame(id, saved)
    }
    const challenge = this.state.challenge && this.saves.challenge()
    if (challenge) this.play(challenge, 0)
    else this.put(this.state.game)
    this.rateOldWins()
  }

  private begin(next: Pick<GameState, 'deal' | 'mode' | 'level' | 'solvable' | 'again' | 'vegas' | 'chosen'>) {
    clearTimeout(this.timer)
    const { phase } = this.state
    const vegasGames = phase === 'playing' || phase === 'resolving' ? this.cashOut() : this.state.vegasGames
    this.counted = false
    this.spent = 0
    this.way = null
    const session = begin(this.kind.deal(next.deal, next.mode))
    const offer = kindNow({ ...next, game: this.state.game, session }).finish(session.table, next.mode)
    this.set({ ...next, session, vegasGames, offer, phase: 'playing', lost: false, blocked: false, lesson: null, truth: null, hint: null, dealt: this.state.dealt + 1 })
    this.lookForAWayOn()
  }

  /** Ends the game and tells the truth about the deal. */
  giveUp() {
    if (this.state.challenge) return this.stopChallenge()
    if (this.state.phase !== 'playing' && this.state.phase !== 'resolving') return
    clearTimeout(this.timer)
    clearTimeout(this.searching)
    this.tick()
    const { game, deal, mode } = this.state
    const truth = this.kind.verdictOf(deal, mode)
    const before = this.state.record
    const record = this.writeLine(before, false, truth ?? 'unknown')
    const line = record === before ? undefined : record.lines.at(-1)
    this.set({ phase: 'over', vegasGames: this.cashOut(), offer: null, hint: null, truth: truth ?? 'looking', record })
    if (truth) return
    this.search(this.kind.searchWin(this.kind.deal(deal, mode), mode, MOST_FOR_TRUTH), 0, ({ answer }) => {
      const isIt = (l: Line) => line && l.at === line.at && l.deal === deal && l.mode === mode
      const known = line && answer !== 'unknown'
        ? this.saves.changeRecord(game, this.state.record, (r) => ({ ...r, lines: r.lines.map((l) => (isIt(l) ? { ...l, winnable: answer } : l)) }))
        : this.state.record
      this.set({ truth: answer, record: known })
    })
  }

  /** Shows what to do next, by the cards that the player can see. What counts as useful is up to each game. */
  hint() {
    const { session, phase, lost, lesson, mode } = this.state
    if (phase !== 'playing') return
    if (lesson) return this.set({ hint: this.lessonMove ?? null })
    const played = session.played.slice(0, session.at).map((p) => p.move)
    const hint = this.way ? this.way[0] : this.kind.suggest(session.table, mode, played)
    if (hint || lost) return this.set({ hint: hint ?? 'none' })
    this.search(this.kind.searchWay(session.table, mode, MOST_FOR_WAY), 0, (way) => {
      this.way = way?.length ? [...way] : null
      this.set({ hint: this.way?.[0] ?? this.kind.otherwise(session.table, mode) ?? 'none' })
      // The search for a way on may have been cut short by this one.
      this.lookForAWayOn()
    })
  }

  change(settings: Partial<Settings>) {
    const next = { ...this.state.settings, ...settings }
    this.saves.keepSettings(this.state.game, next, this.state.challenge ? this.saves.lastGame() : this.state.game)
    this.set({ settings: next })
  }
}
