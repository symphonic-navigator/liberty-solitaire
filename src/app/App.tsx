import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { canRedo, canUndo, type Session } from '../engine/session'
import { clearAddress, readAddress } from './address'
import { Challenges, dayText, goalText } from './Challenges'
import { dayOf, isDay, isOpen, type Day } from './challenges/days'
import { codeOf, isSame, type DealCode } from './codes'
import { Controllers, type Command, type Pad } from './controllers'
import { Clock } from './Clock'
import type { Cursor, Direction } from './cursor'
import { Dialog } from './Dialog'
import { Doors, type DoorState } from './Doors'
import { isSlider, isWriting, moveFocus, pressFocused } from './focus'
import { homeOf } from '../rules/klondike/vegas'
import { balanceOf, cashNow, gainOf, passNow, totalOf, type Game, type GameState } from './game'
import { kindOf } from './games'
import type { GameId } from './games/kind'
import type { Jukebox } from './jukebox'
import { Key, type Shown } from './Key'
import { pickLanguage, say, texts } from './languages'
import { Menu } from './menu/Menu'
import { setSpeed } from './motion'
import { gameName, modeName, oddsText } from './names'
import { Cash, dollars, Score } from './Score'
import { Seat } from './seat'
import type { Sounds } from './sound/player'
import { Table } from './Table'
import { readTable, tellOf } from './tell'
import { useView } from './view'
import { SKIP, Win } from './Win'

/** What lies over the table and takes all input: a dialog, or the sign after a win. */
const dialogNow = () => document.querySelector('dialog[open], [role=alertdialog]')

const focusTable = () => document.querySelector<HTMLElement>('[role=application]')?.focus({ preventScroll: true })

/** So that the space bar still draws after a click on a button. */
const keepFocus = (e: MouseEvent) => e.preventDefault()

const ARROWS: Readonly<Record<string, Direction>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const isArrow = (command: Command): command is Direction => ['up', 'down', 'left', 'right'].includes(command)

const CONTRAST = matchMedia('(prefers-contrast: more)')
const onContrast = (listener: () => void) => {
  CONTRAST.addEventListener('change', listener)
  return () => CONTRAST.removeEventListener('change', listener)
}

/** How far a mouse moves, in pixels, before it takes over. A bump against the table doesn't count. */
const MOUSE_WAKES = 8

/** What undo and redo say. A phone has room for an arrow only. */
function Turn({ text, back }: { text: string; back?: boolean }) {
  return (
    <>
      <span className="phone:hidden">{text}</span>
      <svg viewBox="0 0 24 24" className={`mx-auto -mt-1 hidden size-6 phone:block ${back ? '-scale-x-100' : ''}`} aria-hidden="true">
        <path d="M9 4L4 9l5 5M4 9h10a5 5 0 0 1 0 10H8" fill="none" stroke="currentColor" strokeWidth="2.5" />
      </svg>
    </>
  )
}

interface Props { game: Game; cursor: Cursor; jukebox: Jukebox; sounds: Sounds }

export function App({ game, cursor, jukebox, sounds }: Props) {
  const state = useSyncExternalStore(game.subscribe, game.getState)
  const place = useSyncExternalStore(cursor.subscribe, cursor.getState)
  const view = useView()
  const [shown, setShown] = useState<Shown>(null)
  const [holding, setHolding] = useState(false)
  const [elsewhere, setElsewhere] = useState(false)
  const [open, setOpen] = useState<'menu' | 'leave' | 'offer' | { readonly day: Day } | null>(null)
  const [warned, setWarned] = useState(false)
  const [doors, setDoors] = useState<DoorState>('closed')
  const [quiet, setQuiet] = useState(false) // the message about a lost game was put away
  const { session, phase, settings, deal, mode, level, truth, lesson, challenge } = state
  const kind = kindOf(state.game)
  const language = settings.language ?? pickLanguage(navigator.languages)
  const t = texts[language]
  const number = (n: number) => n.toLocaleString(language)
  const close = () => setOpen(null)

  setSpeed(settings.speed)
  const wantsContrast = useSyncExternalStore(onContrast, () => CONTRAST.matches)
  useEffect(() => void document.documentElement.classList.toggle('contrast', settings.highContrast || wantsContrast), [settings.highContrast, wantsContrast])
  useEffect(() => void document.documentElement.classList.toggle('still', settings.speed === 'none'), [settings.speed])

  const gain = gainOf(state)
  const vegas = state.vegas && !lesson
  const cash = state.again ? null : cashNow(state)
  const inHand = { n: vegas ? homeOf(session.table) : 0, cash: dollars(cash ?? 0, language) }
  // The odds belong to the list. A deal from before the list has none.
  const isListed = useMemo(() => !state.again && !!kind.verdictOf(deal, mode), [kind, deal, mode, state.again])
  const about = lesson
    ? [kind.name, t.howTo, say(t.lessonOf, { n: lesson.at + 1, all: kind.lessons.length })]
    : challenge
      ? [dayText(challenge.day, language), ...(level ? [t.levels[level]] : []), goalText(t, state.game, challenge.goal)]
      : vegas
        ? [t.vegas.name, modeName(t, kind, mode), say(t.vegas.pass, passNow(state)), ...(state.again ? [t.vegas.noMoney] : [])]
        : [...(level ? [t.levels[level]] : []), gain ? number(gain) : t.noPoints]
  if (challenge && !lesson) {
    const { done, all, over } = challenge.progress
    if (over) about.push(say(t.challenges.over, { n: done - all }))
    else if (challenge.goal.kind !== 'win') about.push(say(t.challenges.count, { done, all }))
  }
  if (!lesson && (challenge || state.game !== 'klondike')) about.unshift(kind.name)
  if (!lesson && state.chosen) about.push(t.chosen)
  // The odds are counted for endless passes, so in Vegas they would be wrong.
  else if (!lesson && !challenge && !vegas && level && (state.solvable || (!state.again && isListed))) about.push(oddsText(t, kind, mode, level, state.solvable))

  // A deal that the player asked for, by its number or a link, while something stands in its way.
  const [wanted, setWanted] = useState<{ code: DealCode; from: GameId; behind: GameState['challenge'] } | null>(null)
  /** Cards on the table: the deal that was asked for, or any. */
  const dealNext = () => {
    if (wanted) game.playDeal(wanted.code)
    else game.newDeal()
    setWanted(null)
  }
  const ask = (code: DealCode) => {
    const { game: from, challenge: behind } = game.state
    setOpen(null)
    if (game.state.lesson) game.stopTeaching()
    game.switchTo(code.game)
    const { state } = game
    const isThere = (state.phase === 'playing' || state.phase === 'resolving') && isSame(state, code)
    if (!isThere) {
      if (game.isRunning() || state.phase === 'won') setWanted({ code, from, behind })
      if (state.phase === 'won') return setDoors('closing')
      if (game.isRunning()) return setOpen('leave')
      game.playDeal(code)
    }
    offer(code.game)
  }
  /** "Keep playing": everything is as it was before the question. */
  const stay = () => {
    setOpen(null)
    if (wanted?.behind) game.startChallenge(wanted.behind.day, wanted.from)
    else if (wanted) game.switchTo(wanted.from)
    setWanted(null)
  }

  const newGame = () => {
    if (lesson) return game.stopTeaching()
    if (challenge) return openCalendar()
    if (phase === 'won') setDoors('closing')
    else if (phase !== 'over' && session.played.length > 0) return state.lost ? game.giveUp() : setOpen('leave')
    else dealNext()
  }
  /** The calendar, at the day that lies on the table or else today. After a win there is nothing to go back to but the game that waits. */
  const openCalendar = (wish?: Day) => {
    const today = dayOf(new Date())
    const day = wish && isOpen(wish, today) ? wish : challenge?.day ?? today
    if (challenge && phase === 'won') leaveChallenge()
    setOpen({ day })
  }
  const leaveChallenge = () => {
    if (phase === 'won') jukebox.land()
    game.stopChallenge()
  }
  const arrive = () => {
    if (doors === 'opening') return setDoors('open')
    if (elsewhere) return setDoors('closed')
    jukebox.land()
    dealNext()
    setDoors('opening')
  }
  /** `firmly` also when another window plays. A controller reaches every window, so it may not do that. */
  const enter = async (firmly: boolean) => {
    const play = () => { jukebox.start(); sounds.start() }
    if (firmly) play()
    if (!(await seat.take(firmly))) return
    play()
    jukebox.land()
    game.wake()
    // Dealt before the player's eyes, if nothing stands in its way. Otherwise it is asked about once the doors are open.
    if (invited && !isDay(invited) && !game.isRunning(invited.game)) game.playDeal(invited)
    setElsewhere(false)
    setDoors('opening')
  }
  const leaveSeat = () => {
    game.sleep()
    jukebox.sleep()
    sounds.sleep()
    cursor.hide()
    setOpen(null)
    setElsewhere(true)
    setDoors('closing')
  }
  const latest = useRef(leaveSeat)
  latest.current = leaveSeat
  const [seat] = useState(() => new Seat(() => latest.current()))
  const choose = (id: GameId) => {
    setOpen(null)
    game.switchTo(id)
    offer(id)
  }
  const offer = (id: GameId) => {
    const { settings } = game.state
    // Whoever finds this game knows Klondike, as likely as not.
    if (id !== 'klondike' && !settings.taught && kindOf(id).lessons.length) setOpen('offer')
  }
  /** The answer to whether somebody wants to be shown a game. It is asked only once. */
  const answerOffer = (yes: boolean) => {
    setOpen(null)
    game.change({ taught: true })
    if (yes) game.teach()
  }
  // What a link asks for. It waits for the doors.
  const [invited, setInvited] = useState(readAddress)
  useEffect(() => {
    const look = () => {
      const code = readAddress()
      if (!code) return
      clearAddress()
      setInvited(code)
    }
    look()
    addEventListener('hashchange', look)
    return () => removeEventListener('hashchange', look)
  }, [])
  useEffect(() => {
    if (!invited || doors !== 'open') return
    setInvited(null)
    if (!isDay(invited)) ask(invited)
    // A day still to come leads to today.
    else openCalendar(invited)
  }, [invited, doors])

  const toggleMusic = () => game.change({ music: !settings.music })

  useEffect(() => jukebox.set(settings.music, settings.volume), [settings.music, settings.volume])
  useEffect(() => sounds.set(settings.sounds), [settings.sounds])
  // Cards in the cursor's hand: taken up, or put back where they were.
  const hand = useRef<Session | null>(null)
  useEffect(() => {
    if (place.held && !hand.current) sounds.play([{ sound: 'pick' }])
    else if (!place.held && hand.current === session) sounds.play([{ sound: 'put', gain: 0.6 }])
    hand.current = place.held ? session : null
  }, [place.held])
  useEffect(() => { if (!state.lost) setQuiet(false) }, [state.lost])

  // What just happened, in words.
  const [told, setTold] = useState({ text: '', count: 0 })
  const tell = (text: string) => text && setTold(({ count }) => ({ text, count: count + 1 }))
  const before = useRef(state)
  useEffect(() => {
    tell(tellOf(t, game.board, before.current, state))
    before.current = state
  }, [state])

  // The clock runs while somebody can play.
  const [hidden, setHidden] = useState(document.hidden)
  useEffect(() => {
    const look = () => setHidden(document.hidden)
    const leave = () => game.rest()
    document.addEventListener('visibilitychange', look)
    addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', look)
      removeEventListener('pagehide', leave)
    }
  }, [])
  const runs = doors === 'open' && !open && !challenge?.sign && !hidden
  useEffect(() => {
    if (!runs) return
    game.wakeClock()
    const timer = setInterval(() => game.tick(), 1000)
    return () => {
      clearInterval(timer)
      game.rest()
    }
  }, [runs])
  // A screen reader hands the keys to the game only while the table has the focus.
  useEffect(() => {
    if (doors === 'open' && !dialogNow() && document.activeElement === document.body) focusTable()
  }, [doors, open, truth])

  useEffect(() => void (document.documentElement.lang = language), [language])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const arrow = ARROWS[e.key]
      const box = dialogNow()
      if (box && !e.altKey && !e.ctrlKey && !e.metaKey && doors !== 'closing') {
        // Enter, Space, Tab and Esc mean there what they mean everywhere.
        const checks = e.key === 'Enter' && document.activeElement instanceof HTMLInputElement && !isSlider(document.activeElement)
        if (!arrow && !checks) return
        if (isWriting(document.activeElement) && (checks || arrow === 'left' || arrow === 'right' || document.activeElement instanceof HTMLTextAreaElement)) return
        e.preventDefault()
        setShown('keys')
        return arrow ? moveFocus(box, arrow, true) : pressFocused(box, true)
      }
      if (e.defaultPrevented || open || truth || e.altKey || doors === 'closed' || doors === 'closing') return
      const key = e.key.toLowerCase()
      const command = e.ctrlKey || e.metaKey
      let act: (() => void) | undefined
      if (command && key === 'z') act = () => (e.shiftKey ? game.redo() : game.undo())
      else if (command && key === 'y') act = () => game.redo()
      else if (command) return
      else if (arrow) act = () => { setShown('keys'); run(arrow) }
      else if (e.repeat) return
      else if (key === ' ' && !(e.target instanceof HTMLButtonElement)) act = () => cursor.draw()
      else if (key === 'enter' && !(e.target instanceof HTMLButtonElement)) act = () => { setShown('keys'); run('press') }
      else if (key === 'escape') act = () => run(cursor.state.held ? 'back' : closable ? 'back' : 'menu')
      else if (key === 'f') act = () => game.finish()
      else if (key === 'n') act = newGame
      else if (key === 'm') act = toggleMusic
      else if (key === 'h') act = () => game.hint()
      else if (key === 't') act = () => tell(readTable(t, game.board, session.table, place.at?.pile))
      if (!act) return
      e.preventDefault()
      act()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const stock = kind.board.upper.stock !== undefined
  const onStock = stock && place.visible && place.at?.count === 0
  /** Put away with B or Esc, before Esc opens the menu. */
  const closable = (state.cannotSave && !warned) || (state.lost && phase === 'playing' && !quiet) || !!lesson

  /** What a key or a button of a controller asks for, at the table. */
  const run = (command: Command) => {
    if (isArrow(command) || command === 'press') focusTable()
    if (isArrow(command)) cursor.move(command)
    else if (command === 'press' && lesson?.done) game.teach(lesson.at + 1)
    else if (command === 'press') cursor.press()
    else if (command === 'draw') cursor.draw()
    else if (command === 'hint') game.hint()
    else if (command === 'undo') game.undo()
    else if (command === 'redo') game.redo()
    else if (command === 'menu') setOpen('menu')
    else if (command === 'holdFinish' && phase === 'resolving') game.finish()
    else if (command === 'finish' && phase === 'playing') game.finish()
    else if (command === 'back' && !cursor.back()) {
      if (lesson) game.stopTeaching()
      else if (state.cannotSave && !warned) setWarned(true)
      else setQuiet(true)
    }
  }

  const runController = (command: Command) => {
    setHolding(command === 'holdFinish' && phase === 'playing' && !!state.offer)
    if (command === 'letGo') return
    jukebox.resume()
    sounds.rest()
    if (doors === 'closing') return
    const box = dialogNow()
    if (doors === 'closed') return command === 'press' ? void enter(false) : undefined
    if (!box) return phase === 'won' ? void dispatchEvent(new Event(SKIP)) : run(command)
    if (isArrow(command)) moveFocus(box, command, false)
    else if (command === 'press') pressFocused(box, false)
    // As if Esc had been pressed. After a win there is nothing to go back to.
    else if ((command === 'back' || command === 'menu') && box instanceof HTMLDialogElement) box.dispatchEvent(new Event('cancel', { cancelable: true }))
  }

  const [controllers] = useState(() => new Controllers())
  const onFrame = useRef((_now: number) => {})
  onFrame.current = (now) => {
    let pads: readonly (Pad | null)[]
    try {
      pads = navigator.getGamepads()
    } catch {
      return // A page around the game may forbid it.
    }
    const before = controllers.symbols
    const commands = controllers.read(pads, now)
    // One that just appeared shows its buttons, unless somebody is already playing in another way.
    if (commands.length || (!before && controllers.symbols && doors === 'closed')) setShown(controllers.symbols)
    for (const command of commands) runController(command)
    if (!commands.length && !controllers.symbols && shown && shown !== 'keys') setShown(null)
  }
  useEffect(() => {
    let frame = 0
    const loop = (now: number) => {
      onFrame.current(now)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [])

  // The mouse or a finger takes over.
  const mouse = useRef({ x: 0, y: 0 })
  useEffect(() => {
    const from = { ...mouse.current }
    const take = () => {
      setShown(null)
      cursor.hide()
    }
    const onMove = (e: PointerEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY }
      if (shown && Math.hypot(e.clientX - from.x, e.clientY - from.y) > MOUSE_WAKES) take()
    }
    const onDown = () => {
      jukebox.resume()
      sounds.rest()
      take()
    }
    addEventListener('pointermove', onMove)
    addEventListener('pointerdown', onDown, true)
    return () => {
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerdown', onDown, true)
    }
  }, [shown])

  // Nobody reaches through closed doors, not with Tab either.
  const shut = doors === 'closed' || doors === 'closing'

  return (
    <div className={`rays safe flex h-dvh flex-col ${settings.leftHanded ? 'left-handed sideways:flex-row-reverse' : 'sideways:flex-row'} ${shown ? 'by-hand' : ''}`}>
      <header inert={shut} className={`flex h-14 shrink-0 items-center gap-4 border-b border-gold/40 bg-night/60 px-4 upright:gap-2 upright:px-2 sideways:h-full sideways:w-20 sideways:flex-col-reverse sideways:justify-end sideways:gap-2 ${settings.leftHanded ? 'sideways:border-l' : 'sideways:border-r'} sideways:border-b-0 sideways:px-0 sideways:py-2`}>
        <h1 className="mr-auto truncate pt-1 font-title text-xl text-gold sm:text-2xl upright:hidden sideways:hidden">Liberty Solitaire</h1>
        <p className={`hidden truncate pt-1 ${vegas ? 'xl:block' : 'lg:block'} sideways:hidden!`} data-testid="about">{about.join(' · ')}</p>
        {settings.counters && !lesson && <Clock game={game} t={t} className={`hidden pt-1 whitespace-nowrap ${vegas ? 'xl:inline' : 'lg:inline'} sideways:block! sideways:text-center sideways:text-xs/4 sideways:whitespace-normal!`} />}
        {vegas && cash !== null && <p className="hidden text-center text-xs/4 sideways:block">{t.vegas.thisGame}<br />{dollars(cash, language)}</p>}
        {vegas
          ? <Cash game={cash} balance={balanceOf(state)} t={t} language={language} />
          : <Score value={totalOf(state)} label={t.score} language={language} testId="score" />}
        <button className="button px-3!" aria-label={t.music} aria-pressed={settings.music} title={`${t.music} (M)`} onClick={toggleMusic} onMouseDown={keepFocus}>
          <svg viewBox="0 0 24 24" className="-mt-1 size-6" aria-hidden="true">
            <path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <circle cx="6" cy="18" r="3.4" fill="currentColor" /><circle cx="17" cy="16" r="3.4" fill="currentColor" />
            {!settings.music && <path d="M2 2l20 20" stroke="var(--color-gold)" strokeWidth="3" />}
          </svg>
        </button>
        <button className="button inline-flex items-center px-3!" aria-label={t.menu} onClick={() => setOpen('menu')}>
          <svg viewBox="0 0 24 24" className="-mt-1 size-6" aria-hidden="true"><path d="M2 5h20M5 12h14M8 19h8" stroke="currentColor" strokeWidth="2.5" /></svg>
          <span className="max-sm:hidden"><Key shown={shown} command="menu" /></span>
        </button>
      </header>
      {/* Vegas has two sums to show, so it needs this second line on wider screens too. */}
      <p className={`border-b border-gold/40 bg-night/60 pt-1 text-center text-base ${vegas ? 'xl:hidden' : 'lg:hidden'} upright:text-sm/6 sideways:hidden!`}>{[...about, ...(vegas && cash !== null ? [`${t.vegas.thisGame} ${dollars(cash, language)}`.replaceAll(' ', '\u00a0')] : [])].join(' · ')}{settings.counters && !lesson && <> · <Clock game={game} t={t} className="whitespace-nowrap" /></>}</p>

      {/* Mounted when the doors begin to open, so that the cards are dealt before the player's eyes. */}
      {doors === 'closed' ? <div className="flex-1" /> : <Table key={`${state.game} ${lesson?.at ?? ''} ${challenge?.day ?? ''}`} game={game} state={state} cursor={place} sounds={sounds} t={t} delay={doors === 'opening' ? 1000 : 0} view={view} />}

      <footer inert={shut} className="grid h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-4 upright:grid-cols-[1fr_auto] upright:px-2 sideways:flex sideways:h-full sideways:w-23 sideways:flex-col sideways:items-stretch sideways:px-1 sideways:py-2" onMouseDown={keepFocus}>
        <div className="flex gap-2 sideways:mb-auto sideways:flex-wrap sideways:gap-1.5 upright:gap-1.5">
          <button className="button px-3! sm:px-4.5! phone:flex-1" aria-label={t.undo} disabled={phase === 'won' || phase === 'over' || !canUndo(session)} onClick={() => game.undo()}><Turn text={t.undo} /><Key shown={shown} command="undo" /></button>
          <button className="button px-3! phone:flex-1" aria-label={t.redo} disabled={phase !== 'playing' || !canRedo(session)} onClick={() => game.redo()}><Turn text={t.redo} back /><Key shown={shown} command="redo" /></button>
          <button className="button px-3! sm:px-4.5! sideways:w-full sideways:px-1!" disabled={phase !== 'playing'} title={`${t.hint} (H)`} onClick={() => game.hint()}>{t.hint}<Key shown={shown} command="hint" /></button>
        </div>
        {(state.offer || phase === 'resolving') ? (
          <button className={`button chosen text-lg upright:px-6! sideways:px-1! sideways:text-base ${holding ? 'holding' : ''}`} onClick={() => game.finish()}>
            {t.finish}<Key shown={shown} command="finish" />{shown && shown !== 'keys' && phase === 'playing' && <span className="ml-2 text-sm">{t.hold}</span>}
          </button>
        ) : shown && phase === 'playing' && !lesson?.done ? (
          // What the two main buttons do right now.
          <p className="hidden gap-5 pt-1 whitespace-nowrap md:flex phone:hidden" data-testid="legend">
            <span>{place.held ? t.putDown : onStock ? t.drawCard : t.pickUp}<Key shown={shown} command="press" /></span>
            {place.held ? <span>{t.putBack}<Key shown={shown} command="back" /></span> : stock && !onStock && <span>{t.drawCard}<Key shown={shown} command="draw" /></span>}
          </p>
        ) : <span className="phone:hidden" />}
        {/* On an upright phone there is room for one of the two. The other one is in the menu as well. */}
        <button className={`button justify-self-end px-3! sm:px-4.5! sideways:px-1! sideways:leading-tight ${state.offer || phase === 'resolving' ? 'upright:hidden' : ''} ${challenge ? 'sideways:text-sm' : ''}`} onClick={newGame}>{challenge && !lesson ? t.challenges.calendar : t.newGame}<Key shown={shown} command="new" /></button>
      </footer>

      {state.cannotSave && !warned && (
        <div className="framed message z-3000 mx-auto flex max-w-lg items-center gap-4 p-6" role="alert">
          <p className="flex-1">{t.cannotSave}</p>
          <button className="button" onClick={() => setWarned(true)}>{t.close}</button>
        </div>
      )}

      {state.hint === 'none' && !state.lost && (
        <p className="framed message z-2400 mx-auto max-w-md px-6 py-4 text-center" role="status">{t.hintNone}</p>
      )}

      {state.blocked && (
        <p className="framed message z-2400 mx-auto max-w-md px-6 py-4 text-center" role="status">{t.blocked}</p>
      )}

      {lesson && doors === 'open' && (
        <div className="framed message z-2400 mx-auto flex max-w-3xl flex-wrap items-center justify-end gap-3 px-6 py-4" data-testid="lesson">
          <p className="min-w-60 flex-1 text-lg/snug" role="status">{lesson.done && lesson.at === kind.lessons.length - 1 ? t.lessonsDone : t.lessons[state.game][lesson.at]}</p>
          {lesson.done ? (
            <button key="next" className="button chosen" onMouseDown={keepFocus} onClick={() => game.teach(lesson.at + 1)}>{lesson.at === kind.lessons.length - 1 ? t.play : t.next}<Key shown={shown} command="press" /></button>
          ) : (
            <button key="skip" className="button" onMouseDown={keepFocus} onClick={() => game.stopTeaching()}>{t.skip}<Key shown={shown} command="back" /></button>
          )}
        </div>
      )}

      {state.lost && phase === 'playing' && !quiet && doors === 'open' && (
        // Between Undo and New game, which are the two ways on. Above them where there is no room.
        <div className="framed message z-2400 mx-auto flex max-w-2xl items-center gap-4 py-3 pr-4 pl-6 lg:bottom-2" role="alert">
          <div className="flex-1">
            <h2 className="font-title text-xl text-gold">{vegas ? t.vegas.lostTitle : t.lostTitle}</h2>
            <p className="text-base/tight">{vegas ? t.vegas.lostText : kind.board.columns.some((column) => session.table[column]!.some((card) => !card.faceUp)) ? t.lostText : kind.clears ? t.lostTextClear : t.lostTextOpen}</p>
          </div>
          <button className="button px-4! text-xl" aria-label={t.close} onClick={() => setQuiet(true)}>×</button>
        </div>
      )}

      {phase === 'won' && <Win state={state} t={t} language={language} jukebox={jukebox} sounds={sounds} symbols={shown} played={game.time} onNext={newGame} onAgain={() => { jukebox.land(); game.tryAgain() }} />}

      <Doors state={doors} t={t} sounds={sounds} symbols={shown} elsewhere={elsewhere} invited={isDay(invited) ? say(t.challenges.invited, { day: dayText(invited, language) }) : invited ? say(t.invited, { game: gameName(t, invited), code: codeOf(invited) }) : ''} onEnter={() => void enter(true)} onArrive={arrive} />

      {open && typeof open === 'object' && (
        <Challenges
          state={state} t={t} language={language} first={open.day} onClose={close}
          onPlay={(day, id) => { close(); game.startChallenge(day, id) }}
        />
      )}

      {challenge?.sign && !open && (
        <Dialog title={t.challenges.doneTitle} onClose={() => game.closeSign()}>
          <p className="mb-1 text-lg">{goalText(t, state.game, challenge.goal)}</p>
          <p className="mb-6">{t.challenges.doneText}</p>
          <div className="flex flex-wrap gap-3">
            <button className="button chosen" autoFocus onClick={() => { game.closeSign(); openCalendar() }}>{t.challenges.back}</button>
            <button className="button" onClick={() => game.closeSign()}>{t.challenges.playOn}</button>
          </div>
        </Dialog>
      )}

      {open === 'leave' && (
        <Dialog title={t.leaveTitle} onClose={stay}>
          {vegas && !state.again && <p className="mb-2 text-gold">{say(t.vegas.leaveText, inHand)}</p>}
          <p className="mb-6">{t.leaveText}</p>
          <div className="flex flex-wrap gap-3">
            <button className="button chosen" onClick={() => { close(); game.giveUp() }}>{t.newGame}</button>
            <button className="button" onClick={stay}>{t.leaveNo}</button>
          </div>
        </Dialog>
      )}

      {open === 'offer' && (
        <Dialog title={say(t.offerTitle, { game: kind.name })} onClose={() => answerOffer(false)}>
          <p className="mb-6">{t.offerText}</p>
          <div className="flex flex-wrap gap-3">
            <button className="button chosen" autoFocus onClick={() => answerOffer(true)}>{t.offerYes}</button>
            <button className="button" onClick={() => answerOffer(false)}>{t.offerNo}</button>
          </div>
        </Dialog>
      )}

      {truth && (
        // Once the truth is out, this game is over: closing the message begins the next one.
        <Dialog title={t[`${truth}Title`]} onClose={newGame}>
          {vegas && !state.again && <p className="mb-2 text-gold" data-testid="cashed">{say(t.vegas.cashed, inHand)}</p>}
          <p className="mb-6" role="status">{vegas && truth !== 'looking' ? t.vegas[`${truth}Text`] : t[`${truth}Text`]}</p>
          <div className="flex flex-wrap gap-3">
            <button className="button chosen" autoFocus onClick={newGame}>{t.newGame}</button>
            {truth !== 'no' && <button className="button" onClick={() => { setWanted(null); game.tryAgain() }}>{t.tryAgain} ({vegas ? t.vegas.noMoney : t.noPoints})</button>}
          </div>
        </Dialog>
      )}

      {open === 'menu' && (
        <Menu about={view === 'sideways' ? about.join(' · ') : undefined} game={game} state={state} t={t} sounds={sounds} language={language} number={number} symbols={shown} onPlay={ask} onClose={close} onNew={() => { close(); if (challenge) leaveChallenge(); else newGame() }} onCalendar={() => openCalendar()} onChoose={choose} />
      )}

      {/* What only a screen reader says. The space makes it speak when the same thing happens twice. */}
      <p className="sr-only" role="log" aria-live="polite" data-testid="told">{told.text}{told.count % 2 ? '\u00a0' : ''}</p>
    </div>
  )
}
