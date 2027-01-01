import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { canRedo, canUndo, type Session } from '../engine/session'
import { Challenges, dayText, goalText } from './Challenges'
import { dayOf, type Day } from './challenges/days'
import { Controllers, type Command, type Pad } from './controllers'
import type { Cursor, Direction } from './cursor'
import { Dialog } from './Dialog'
import { Doors, type DoorState } from './Doors'
import { LEVELS, type Level } from './deals/list'
import { isSlider, moveFocus, pressFocused } from './focus'
import { gainOf, totalOf, type Game } from './game'
import { KINDS, kindOf } from './games'
import type { GameId } from './games/kind'
import type { Jukebox } from './jukebox'
import { Key, type Shown } from './Key'
import { LANGUAGE_NAMES, LANGUAGES, pickLanguage, say, texts } from './languages'
import { modeName } from './modes'
import { pointsFor, solvableOf } from './record'
import { Score } from './Score'
import { Seat } from './seat'
import type { Sounds } from './sound/player'
import { Table } from './Table'
import { SKIP, Win } from './Win'

/** What lies over the table and takes all input: a dialog, or the sign after a win. */
const dialogNow = () => document.querySelector('dialog[open], [role=alertdialog]')

/** So that the space bar still draws after a click on a button. */
const keepFocus = (e: MouseEvent) => e.preventDefault()

const ARROWS: Readonly<Record<string, Direction>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const isArrow = (command: Command): command is Direction => ['up', 'down', 'left', 'right'].includes(command)

/** Links always lead there. What follows the # may not reach the game inside an artifact. */
const HOME = 'https://symphonic-navigator.github.io/liberty-solitaire/'

/** How far a mouse moves, in pixels, before it takes over. A bump against the table doesn't count. */
const MOUSE_WAKES = 8

interface Props { game: Game; cursor: Cursor; jukebox: Jukebox; sounds: Sounds }

export function App({ game, cursor, jukebox, sounds }: Props) {
  const state = useSyncExternalStore(game.subscribe, game.getState)
  const place = useSyncExternalStore(cursor.subscribe, cursor.getState)
  const [shown, setShown] = useState<Shown>(null)
  const [holding, setHolding] = useState(false)
  const [elsewhere, setElsewhere] = useState(false)
  const [open, setOpen] = useState<'menu' | 'leave' | 'offer' | { readonly day: Day } | null>(null)
  const [warned, setWarned] = useState(false)
  const [doors, setDoors] = useState<DoorState>('closed')
  const [quiet, setQuiet] = useState(false) // the message about a lost game was put away
  const { session, phase, settings, record, deal, mode, level, truth, lesson, challenge } = state
  const kind = kindOf(state.game)
  const language = settings.language ?? pickLanguage(navigator.languages)
  const t = texts[language]
  const number = (n: number) => n.toLocaleString(language)
  const points = (n: number) => say(t.points, { points: number(n) })
  const close = () => setOpen(null)
  const solvable = solvableOf(kind, record.wins)

  const gain = gainOf(state)
  const oddsText = (mode: number, level: Level, solvable: boolean) => {
    const odds = solvable ? null : kind.oddsOf(mode, level)
    return odds ? say(t.odds, { n: odds }) : t.allSolvable
  }
  // The odds belong to the list. A deal from before the list has none.
  const isListed = useMemo(() => !!kind.verdictOf(deal, mode), [kind, deal, mode])
  const about = lesson
    ? [kind.name, t.howTo, say(t.lessonOf, { n: lesson.at + 1, all: kind.lessons.length })]
    : challenge
      ? [dayText(challenge.day, language), t.levels[level], goalText(t, state.game, challenge.goal)]
      : [t.levels[level], gain ? number(gain) : t.noPoints]
  if (challenge && !lesson) {
    const { done, all, over } = challenge.progress
    if (over) about.push(say(t.challenges.over, { n: done - all }))
    else if (challenge.goal.kind !== 'win') about.push(say(t.challenges.count, { done, all }))
  }
  if (!lesson && (challenge || state.game !== 'klondike')) about.unshift(kind.name)
  if (!lesson && !challenge && (state.solvable || (!state.again && isListed))) about.push(oddsText(mode, level, state.solvable))

  const newGame = () => {
    if (lesson) return game.stopTeaching()
    if (challenge) return openCalendar()
    if (phase === 'won') setDoors('closing')
    else if (phase !== 'over' && session.at > 0) return state.lost ? game.giveUp() : setOpen('leave')
    else game.newDeal()
  }
  /** The calendar, at the day that lies on the table or else today. After a win there is nothing to go back to but the game that waits. */
  const openCalendar = () => {
    const day = challenge?.day ?? dayOf(new Date())
    if (challenge && phase === 'won') leaveChallenge()
    setOpen({ day })
  }
  const leaveChallenge = () => {
    if (phase === 'won') jukebox.land()
    game.stopChallenge()
  }
  const shareDay = async (day: Day) => {
    const link = `${HOME}#${day}`
    try {
      await navigator.clipboard.writeText(link)
      return null
    } catch {
      return link
    }
  }
  const arrive = () => {
    if (doors === 'opening') return setDoors('open')
    if (elsewhere) return setDoors('closed')
    jukebox.land()
    game.newDeal()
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
    const { settings } = game.state
    if (!settings.taught && kindOf(id).lessons.length) setOpen('offer')
  }
  /** The answer to whether somebody wants to be shown a game. It is asked only once. */
  const answerOffer = (yes: boolean) => {
    setOpen(null)
    game.change({ taught: true })
    if (yes) game.teach()
  }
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

  useEffect(() => void (document.documentElement.lang = language), [language])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const arrow = ARROWS[e.key]
      const box = dialogNow()
      if (box && !e.altKey && !e.ctrlKey && !e.metaKey && doors !== 'closing') {
        // Enter, Space, Tab and Esc mean there what they mean everywhere.
        const checks = e.key === 'Enter' && document.activeElement instanceof HTMLInputElement && !isSlider(document.activeElement)
        if (!arrow && !checks) return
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
    if (isArrow(command) || command === 'press') (document.activeElement as HTMLElement | null)?.blur()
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
    <div className={`rays flex h-dvh flex-col ${shown ? 'by-hand' : ''}`}>
      <header inert={shut} className="flex h-14 shrink-0 items-center gap-4 border-b border-gold/40 bg-night/60 px-4">
        <h1 className="mr-auto truncate pt-1 font-title text-xl text-gold sm:text-2xl">Liberty Solitaire</h1>
        <p className="hidden truncate pt-1 lg:block" data-testid="about">{about.join(' · ')}</p>
        <Score value={totalOf(state)} label={t.score} language={language} testId="score" />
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
      <p className="border-b border-gold/40 bg-night/60 pt-1 text-center text-base lg:hidden">{about.join(' · ')}</p>

      {/* Mounted when the doors begin to open, so that the cards are dealt before the player's eyes. */}
      {doors === 'closed' ? <div className="flex-1" /> : <Table key={`${state.game} ${lesson?.at ?? ''} ${challenge?.day ?? ''}`} game={game} state={state} cursor={place} sounds={sounds} t={t} delay={doors === 'opening' ? 1000 : 0} />}

      <footer inert={shut} className="grid h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-4" onMouseDown={keepFocus}>
        <div className="flex gap-2">
          <button className="button px-3! sm:px-4.5!" disabled={phase === 'won' || phase === 'over' || !canUndo(session)} onClick={() => game.undo()}>{t.undo}<Key shown={shown} command="undo" /></button>
          <button className="button px-3! max-sm:hidden" disabled={phase !== 'playing' || !canRedo(session)} onClick={() => game.redo()}>{t.redo}<Key shown={shown} command="redo" /></button>
          <button className="button px-3! sm:px-4.5!" disabled={phase !== 'playing'} title={`${t.hint} (H)`} onClick={() => game.hint()}>{t.hint}<Key shown={shown} command="hint" /></button>
        </div>
        {(state.offer || phase === 'resolving') ? (
          <button className={`button chosen text-lg ${holding ? 'holding' : ''}`} onClick={() => game.finish()}>
            {t.finish}<Key shown={shown} command="finish" />{shown && shown !== 'keys' && phase === 'playing' && <span className="ml-2 text-sm">{t.hold}</span>}
          </button>
        ) : shown && phase === 'playing' && !lesson?.done ? (
          // What the two main buttons do right now.
          <p className="hidden gap-5 pt-1 whitespace-nowrap md:flex" data-testid="legend">
            <span>{place.held ? t.putDown : onStock ? t.drawCard : t.pickUp}<Key shown={shown} command="press" /></span>
            {place.held ? <span>{t.putBack}<Key shown={shown} command="back" /></span> : stock && !onStock && <span>{t.drawCard}<Key shown={shown} command="draw" /></span>}
          </p>
        ) : <span />}
        <button className="button justify-self-end px-3! sm:px-4.5!" onClick={newGame}>{challenge && !lesson ? t.challenges.title : t.newGame}<Key shown={shown} command="new" /></button>
      </footer>

      {state.cannotSave && !warned && (
        <div className="framed fixed inset-x-4 bottom-20 z-3000 mx-auto flex max-w-lg items-center gap-4 p-6" role="alert">
          <p className="flex-1">{t.cannotSave}</p>
          <button className="button" onClick={() => setWarned(true)}>{t.close}</button>
        </div>
      )}

      {state.hint === 'none' && !state.lost && (
        <p className="framed fixed inset-x-3 bottom-20 z-2400 mx-auto max-w-md px-6 py-4 text-center" role="status">{t.hintNone}</p>
      )}

      {state.blocked && (
        <p className="framed fixed inset-x-3 bottom-20 z-2400 mx-auto max-w-md px-6 py-4 text-center" role="status">{t.blocked}</p>
      )}

      {lesson && doors === 'open' && (
        <div className="framed fixed inset-x-3 bottom-18 z-2400 mx-auto flex max-w-3xl flex-wrap items-center justify-end gap-3 px-6 py-4" data-testid="lesson">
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
        <div className="framed fixed inset-x-3 bottom-20 z-2400 mx-auto flex max-w-2xl items-center gap-4 py-3 pr-4 pl-6 lg:bottom-2" role="alert">
          <div className="flex-1">
            <h2 className="font-title text-xl text-gold">{t.lostTitle}</h2>
            <p className="text-base/tight">{kind.board.columns.some((column) => session.table[column]!.some((card) => !card.faceUp)) ? t.lostText : t.lostTextOpen}</p>
          </div>
          <button className="button px-4! text-xl" aria-label={t.close} onClick={() => setQuiet(true)}>×</button>
        </div>
      )}

      {phase === 'won' && <Win state={state} t={t} language={language} jukebox={jukebox} sounds={sounds} symbols={shown} onNext={newGame} onAgain={() => { jukebox.land(); game.tryAgain() }} />}

      <Doors state={doors} t={t} sounds={sounds} symbols={shown} elsewhere={elsewhere} onEnter={() => void enter(true)} onArrive={arrive} />

      {open && typeof open === 'object' && (
        <Challenges
          state={state} t={t} language={language} first={open.day} onClose={close} onShare={shareDay}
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
        <Dialog title={t.leaveTitle} onClose={close}>
          <p className="mb-6">{t.leaveText}</p>
          <div className="flex flex-wrap gap-3">
            <button className="button chosen" onClick={() => { close(); game.giveUp() }}>{t.newGame}</button>
            <button className="button" onClick={close}>{t.leaveNo}</button>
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
          <p className="mb-6" role="status">{t[`${truth}Text`]}</p>
          <div className="flex flex-wrap gap-3">
            <button className="button chosen" autoFocus onClick={newGame}>{t.newGame}</button>
            {truth !== 'no' && <button className="button" onClick={() => game.tryAgain()}>{t.tryAgain} ({t.noPoints})</button>}
          </div>
        </Dialog>
      )}

      {open === 'menu' && (
        <Dialog title={t.menu} onClose={close}>
          <button className="button mb-2 w-full" onClick={() => { close(); if (challenge) leaveChallenge(); else newGame() }}>{challenge ? t.challenges.leave : t.newGame}</button>
          <button className="button mb-2 w-full" onClick={openCalendar}>{t.challenges.title}</button>
          {KINDS.length > 1 && (
            <div className="mb-2 grid grid-cols-3 gap-2" role="group" aria-label={t.game}>
              {KINDS.map(({ id, name }) => (
                <button key={id} className={`button px-1! ${id === state.game ? 'chosen' : ''}`} aria-pressed={id === state.game} onClick={() => choose(id)}>{name}</button>
              ))}
            </div>
          )}
          {kind.lessons.length > 0 && <button className="button w-full" onClick={() => { close(); game.teach() }}>{t.howTo}</button>}
          <h3 className="mt-6 mb-2 font-semibold">{t.nextDeal}</h3>
          {kind.modes.length > 1 && (
            <div className="mb-2 grid grid-cols-2 gap-2">
              {kind.modes.map((m) => (
                <button key={m} className={`button px-1! ${settings.mode === m ? 'chosen' : ''}`} aria-pressed={settings.mode === m} onClick={() => game.change({ mode: m })}>
                  {modeName(t, kind, m)}
                </button>
              ))}
            </div>
          )}
          <div className="mb-2 grid grid-cols-3 gap-2" role="group" aria-label={t.level}>
            {LEVELS.map((l) => (
              <button key={l} className={`button px-1! py-2 ${settings.level === l ? 'chosen' : ''}`} aria-pressed={settings.level === l} onClick={() => game.change({ level: l })}>
                {t.levels[l]}
                <span className="block text-sm font-normal">{settings.solvable ? t.noPoints : number(pointsFor(kind, settings.mode, l))}</span>
              </button>
            ))}
          </div>
          <p className="mb-3 text-center text-gold" data-testid="odds">{oddsText(settings.mode, settings.level, settings.solvable)}</p>
          {kind.risky && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" className="size-6 shrink-0 accent-gold" checked={settings.solvable} onChange={(e) => game.change({ solvable: e.target.checked })} />
              <span>{t.solvableOnly}<span className="block text-sm">{t.solvableNote}</span></span>
            </label>
          )}
          <h3 className="mt-6 mb-2 font-semibold">{t.language}</h3>
          <div className="mb-6 grid grid-cols-3 gap-2" role="group" aria-label={t.language}>
            {[null, ...LANGUAGES].map((l) => (
              <button key={l} className={`button px-1! ${l ? '' : 'text-sm/tight'} ${settings.language === l ? 'chosen' : ''}`} aria-pressed={settings.language === l} onClick={() => game.change({ language: l })}>
                {l ? LANGUAGE_NAMES[l] : t.system}
              </button>
            ))}
          </div>
          <label className="mb-1 block font-semibold" htmlFor="volume">{t.music}: {t.volume}</label>
          <input
            id="volume" type="range" min="0" max="100" className="mb-6 h-11 w-full accent-gold"
            value={settings.music ? Math.round(settings.volume * 100) : 0}
            onChange={(e) => game.change({ music: e.target.value !== '0', ...(e.target.value !== '0' && { volume: Number(e.target.value) / 100 }) })}
          />
          <label className="mb-1 block font-semibold" htmlFor="sounds">{t.sounds}: {t.volume}</label>
          <input
            id="sounds" type="range" min="0" max="100" className="mb-6 h-11 w-full accent-gold"
            value={Math.round(settings.sounds * 100)}
            onChange={(e) => {
              const volume = Number(e.target.value) / 100
              game.change({ sounds: volume })
              // Heard at once, so that nobody has to guess.
              sounds.set(volume)
              sounds.play([{ sound: 'put' }])
            }}
          />
          <h3 className="mb-1 font-semibold">{t.statistics}{KINDS.length > 1 && `: ${kind.name}`}</h3>
          <p>{t.played}: {number(record.played)} · {t.won}: {number(record.won)}</p>
          {(record.solvablePlayed > 0 || solvable.won > 0) && (
            <p>{t.solvableOnly}: {t.played}: {number(record.solvablePlayed)} · {t.won}: {number(solvable.won)} · {say(t.worth, { points: points(solvable.worth) })}</p>
          )}
          <p className="mb-6">{say(t.dealNumber, { deal: String(deal) })}</p>
          <button className="button w-full" onClick={close}>{t.close}</button>
          <p className="mt-5 text-center text-base/relaxed">
            {t.musicBy}<br />
            <a className="text-gold underline underline-offset-4" href="https://github.com/symphonic-navigator/liberty-solitaire" target="_blank" rel="noopener">{t.source}</a>
          </p>
        </Dialog>
      )}
    </div>
  )
}
