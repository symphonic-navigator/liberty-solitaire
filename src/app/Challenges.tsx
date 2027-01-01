import { useState } from 'react'
import { challengeOf, CHALLENGED } from './challenges'
import { dateOf, dayOf, FIRST_DAY, isOpen, monthAfter, monthOf, weeksOf, type Day } from './challenges/days'
import type { Goal } from './challenges/goals'
import { Dialog } from './Dialog'
import type { GameState } from './game'
import { kindOf } from './games'
import type { GameId } from './games/kind'
import { say, type Texts } from './languages'
import { modeName } from './names'

export const goalText = (t: Texts, game: GameId, goal: Goal) =>
  goal.kind === 'win' ? t.challenges.win : goal.kind === 'moves' ? say(t.challenges.moves, { n: goal.most }) : say(t.challenges.parts[game], { n: goal.n })

/** British and American readers put a date in another order, so the system's own kind of the language counts. */
const regionOf = (language: string) =>
  navigator.languages.find((tag) => tag.toLowerCase().startsWith(`${language}-`)) ?? (language === 'en' ? 'en-GB' : language)

/** The date in words. Days know no time zone, so none may shift them. */
export const dayText = (day: Day, language: string, style: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat(regionOf(language), { ...style, timeZone: 'UTC' }).format(dateOf(day))

interface Props {
  state: GameState
  t: Texts
  language: string
  /** The day that is open at first. */
  first: Day
  onPlay: (day: Day, game: GameId) => void
  /** Copies a link to the day. Where a page may not copy, the link comes back, to be shown. */
  onShare: (day: Day) => Promise<string | null>
  onClose: () => void
}

/** The calendar with the challenges of every day so far. */
export function Challenges({ state, t, language, first, onPlay, onShare, onClose }: Props) {
  const texts = t.challenges
  const today = dayOf(new Date())
  const [day, setDay] = useState(isOpen(first, today) ? first : today < FIRST_DAY ? FIRST_DAY : today)
  const [month, setMonth] = useState(monthOf(day))
  const [asked, setAsked] = useState<GameId | null>(null)
  const [shared, setShared] = useState<{ link: string | null } | null>(null)
  const { marks, begun } = state
  const isDone = (on: Day, game: GameId) => !!marks[game]?.includes(on)
  const choose = (on: Day) => { setDay(on); setAsked(null); setShared(null) }
  const play = (game: GameId) => {
    // Nothing is lost where no move was made, or where the goal was reached already.
    const untouched = state.challenge && !state.session.played.length
    const waits = begun && !untouched && !isDone(begun.day, begun.game) && !(begun.day === day && begun.game === game)
    if (waits && asked !== game) setAsked(game)
    else onPlay(day, game)
  }

  return (
    <Dialog title={texts.title} wide="very" onClose={onClose}>
      <div className="gap-8 md:grid md:grid-cols-2">
        <section>
          <div className="mb-2 flex items-center justify-between">
            <button className="button px-4!" aria-label={texts.before} disabled={month <= monthOf(FIRST_DAY)} onClick={() => setMonth(monthAfter(month, -1))}>‹</button>
            <h3 className="pt-1 font-semibold first-letter:uppercase" aria-live="polite">{dayText(`${month}-01`, language, { month: 'long', year: 'numeric' })}</h3>
            <button className="button px-4!" aria-label={texts.after} disabled={month >= monthOf(today)} onClick={() => setMonth(monthAfter(month, 1))}>›</button>
          </div>
          <div className="mb-5 grid grid-cols-7 gap-1" data-testid="calendar">
            {/* The first of February 2027 is a Monday. */}
            {weeksOf('2027-02')[0]!.map((name) => <span key={name} className="pt-1 text-center text-sm" aria-hidden="true">{dayText(name!, language, { weekday: 'short' })}</span>)}
            {weeksOf(month).flat().map((on, i) => {
              if (!on) return <span key={`gap${i}`} />
              const done = CHALLENGED.filter((game) => isDone(on, game))
              const all = done.length === CHALLENGED.length
              const label = [dayText(on, language), on === today && texts.today, all ? texts.all : done.length > 0 && say(texts.count, { done: done.length, all: CHALLENGED.length })]
              return (
                <button
                  key={on} disabled={!isOpen(on, today)} aria-pressed={on === day} aria-label={label.filter(Boolean).join(', ')} onClick={() => choose(on)}
                  className={`button relative h-13 px-0! pb-3 ${on === day ? 'chosen' : ''} ${on === today ? 'underline underline-offset-4' : ''}`}
                >
                  {Number(on.slice(8))}
                  <svg viewBox="-20 0 40 12" className="absolute inset-x-0 bottom-1 mx-auto h-3" fill="currentColor" aria-hidden="true">
                    {/* A tower for a whole day, else a light for each challenge done. */}
                    {all ? <path d="M-9 12V8h3V5h3V2h2V0h2v2h2v3h3v3h3v4z" fill={on === day ? 'currentColor' : 'var(--color-gold)'} />
                      : done.map((game, k) => <path key={game} d={`M${(k - (done.length - 1) / 2) * 9} 2l4 4-4 4-4-4z`} fill={on === day ? 'currentColor' : 'var(--color-gold)'} />)}
                  </svg>
                </button>
              )
            })}
          </div>
        </section>
        <section>
          <h3 className="mb-2 font-title text-xl text-gold first-letter:uppercase">{dayText(day, language, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
          <div>
            {CHALLENGED.map((game) => {
              const kind = kindOf(game)
              const { mode, level, goal } = challengeOf(day, game)!
              const done = isDone(day, game)
              const waits = begun?.day === day && begun.game === game
              return (
                <div key={game} className="border-t border-gold/40 py-3" data-testid={`challenge-${game}`}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{[kind.name, kind.modes.length > 1 && modeName(t, kind, mode), t.levels[level]].filter(Boolean).join(' · ')}</p>
                      <p className="font-semibold">{goalText(t, game, goal)}</p>
                      {done && <p className="text-sm text-gold">✓ {texts.done}</p>}
                    </div>
                    <button className={`button shrink-0 px-3! ${done ? '' : 'chosen'}`} aria-label={`${kind.name}: ${waits ? texts.cont : done ? texts.again : t.play}`} onClick={() => play(game)}>
                      {waits ? texts.cont : done ? texts.again : t.play}
                    </button>
                  </div>
                  {asked === game && begun && (
                    <div className="mt-3" role="alert">
                      <p className="mb-2 text-base/snug">{say(texts.waiting, { day: dayText(begun.day, language) })}</p>
                      <div className="flex flex-wrap gap-2">
                        <button className="button chosen px-3!" onClick={() => onPlay(day, game)}>{texts.begin}</button>
                        <button className="button px-3!" onClick={() => setAsked(null)}>{texts.keep}</button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex gap-2">
            <button className="button flex-1 px-2!" onClick={() => void onShare(day).then((link) => setShared({ link }))}>{shared && !shared.link ? texts.copied : texts.share}</button>
            <button className="button flex-1 px-2!" onClick={onClose}>{t.close}</button>
          </div>
          {shared?.link && (
            <label className="mt-3 block">{texts.noCopy}
              <input readOnly className="mt-1 h-11 w-full border border-gold bg-table px-2 select-text" value={shared.link} onFocus={(e) => e.target.select()} />
            </label>
          )}
        </section>
      </div>
    </Dialog>
  )
}
