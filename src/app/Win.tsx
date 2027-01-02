import { useEffect, useRef, useState } from 'react'
import { CopyButton } from './CopyButton'
import { balanceOf, cashNow, gainOf, totalOf, type GameState } from './game'
import { kindOf } from './games'
import type { Jukebox } from './jukebox'
import { goalText } from './Challenges'
import { say, type Texts } from './languages'
import { drawLaunch, FIRST_IGNITION, igniteAt, launchLength } from './launch'
import { calm } from './motion'
import { shareText } from './names'
import { pointsFor } from './record'
import { Cash, dollars, Score } from './Score'
import { Key, type Shown } from './Key'
import type { Sounds } from './sound/player'

interface Props { state: GameState; t: Texts; language: string; jukebox: Jukebox; sounds: Sounds; symbols: Shown; /** How long this game took. */ played: number | null; onNext: () => void; onAgain: () => void }

/** What a controller sends, which has no events of its own. */
export const SKIP = 'skip-launch'

/** What is said, by the number of towers. */
const WON: Readonly<Record<number, 'wonTextOne' | 'wonTextThree' | 'wonTextEight'>> = { 1: 'wonTextOne', 3: 'wonTextThree', 8: 'wonTextEight' }

/** The last card flies home before the posters grow. */
const LANDING = 0.35

export function Win({ state, t, language, jukebox, sounds, symbols, played, onNext, onAgain }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const time = useRef(-LANDING)
  const [done, setDone] = useState(calm)
  const [counted, setCounted] = useState(false)
  const { wins } = state.record
  const { challenge } = state
  const gain = gainOf(state)
  const cash = cashNow(state)
  const kind = kindOf(state.game)
  const points = (n: number) => say(t.points, { points: n.toLocaleString(language) })

  useEffect(() => jukebox.launch(done ? 0 : LANDING + FIRST_IGNITION), [])

  // The score rolls up where it can be seen: here, not behind the launch.
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setCounted(true), 500)
    return () => clearTimeout(timer)
  }, [done])

  useEffect(() => {
    const houses = kind.towers(state.session.table)
    const length = launchLength(houses.length)
    const cards = (kind.board.pads ?? kind.board.homes).map((home) => document.querySelector(`[data-slot=${home}]`)!.getBoundingClientRect())
    const c = canvas.current!.getContext('2d')!
    if (done) time.current = Math.max(time.current, length)
    let last = performance.now()
    const still = calm()
    let frame = 0
    let burning = 0
    const draw = (now: number) => {
      // A hidden window does not skip the show.
      time.current += Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      // The picture follows the music, gently, so that the towers ignite on the beat.
      const since = jukebox.sinceLiftOff()
      if (since !== null && !done) {
        const off = FIRST_IGNITION + since - time.current
        if (Math.abs(off) < 1) time.current += off * 0.1
      }
      const { clientWidth: w, clientHeight: h } = canvas.current!
      const density = Math.min(2, devicePixelRatio)
      if (canvas.current!.width !== Math.round(w * density) || canvas.current!.height !== Math.round(h * density)) {
        canvas.current!.width = Math.round(w * density)
        canvas.current!.height = Math.round(h * density)
      }
      c.setTransform(density, 0, 0, density, 0, 0)
      if (time.current >= 0) drawLaunch(c, still ? length : time.current, w, h, houses, cards)
      if (!done && burning < houses.length && time.current >= igniteAt(burning, houses.length)) {
        burning++
        sounds.play([{ sound: 'rocket', gain: since === null ? 1 : 0.5 }])
      }
      if (!done && time.current >= length) setDone(true)
      if (!still) frame = requestAnimationFrame(draw)
    }
    draw(last)
    if (still) addEventListener('resize', redraw)
    function redraw() { draw(performance.now()) }
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('resize', redraw)
    }
  }, [done])

  useEffect(() => {
    if (done) return
    const skip = (e: Event) => {
      // The press that started it all may still be under way.
      if (time.current < 0) return
      e.preventDefault()
      e.stopImmediatePropagation()
      setDone(true)
    }
    addEventListener('keydown', skip, true)
    addEventListener('pointerdown', skip, true)
    addEventListener(SKIP, skip)
    return () => {
      removeEventListener('keydown', skip, true)
      removeEventListener('pointerdown', skip, true)
      removeEventListener(SKIP, skip)
    }
  }, [done])

  return (
    <div className="fixed inset-0 z-2500 grid place-items-center" data-testid="launch">
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />
      {done && (
        <div className="framed relative mx-4 mt-[30vh] px-8 py-7 text-center sm:px-14 sideways:mt-0 sideways:max-h-[96dvh] sideways:overflow-y-auto sideways:py-5" role="alertdialog" aria-label={t.wonTitle}>
          <h2 className="font-title text-4xl text-gold sm:text-6xl sideways:text-4xl">{t.wonTitle}</h2>
          <p className="mt-3 text-lg sideways:mt-1">{t[WON[kind.towers(state.session.table).length] ?? 'wonText']}</p>
          {challenge ? (
            <p className="mx-auto mt-3 mb-5 max-w-md sideways:mt-1 sideways:mb-3 text-lg text-gold">
              {challenge.progress.reached ? <>{goalText(t, state.game, challenge.goal)}<br />✓ {t.challenges.done}</> : say(t.challenges.missed, { done: challenge.progress.done, all: challenge.progress.all })}
            </p>
          ) : state.vegas
            ? <p className={state.again ? 'mx-auto my-3 max-w-md text-gold' : 'my-3 font-title text-3xl sideways:my-1 text-gold'}>{state.chosen ? t.vegas.winChosen : state.again ? t.vegas.winAgain : dollars(cash, language)}</p>
            : gain
            ? <p className="my-3 font-title text-3xl sideways:my-1 text-gold">+{points(gain)}</p>
            : <p className="mx-auto my-3 max-w-md text-gold">{state.chosen ? t.winChosen : state.again ? t.winAgain : say(t.winSolvable, { points: points(pointsFor(kind, state.mode, state.level ?? undefined)) })}</p>}
          {!challenge && <div className="mb-5 flex justify-center sideways:mb-3">
            {state.vegas
              ? <Cash game={null} balance={balanceOf(state) - (counted ? 0 : cash)} t={t} language={language} />
              : <Score value={totalOf(state, counted || !gain ? wins : wins.slice(0, -1))} label={t.score} language={language} />}
          </div>}
          <div className="flex flex-wrap justify-center gap-3">
            {challenge && !challenge.progress.reached && <button className="button chosen" autoFocus onClick={onAgain}>{t.tryAgain}<Key shown={symbols} command="press" /></button>}
            <button className={`button ${challenge && !challenge.progress.reached ? '' : 'chosen'}`} autoFocus={!challenge || challenge.progress.reached} onClick={onNext}>{challenge ? t.challenges.back : t.newGame}{(!challenge || challenge.progress.reached) && <Key shown={symbols} command="press" />}</button>
            {!challenge && <CopyButton t={t} label={t.share} text={() => shareText(t, state, played)} />}
          </div>
        </div>
      )}
    </div>
  )
}
