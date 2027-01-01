import { useEffect, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { canRedo, canUndo } from '../engine/session'
import type { Draw } from '../rules/klondike/rules'
import { Dialog } from './Dialog'
import type { Game } from './game'
import { LANGUAGE_NAMES, LANGUAGES, pickLanguage, say, texts } from './languages'
import { pointsFor, scoreOf } from './record'
import { Score } from './Score'
import { Table } from './Table'
import { Win } from './Win'

/** So that the space bar still draws after a click on a button. */
const keepFocus = (e: MouseEvent) => e.preventDefault()

export function App({ game }: { game: Game }) {
  const state = useSyncExternalStore(game.subscribe, game.getState)
  const [open, setOpen] = useState<'menu' | 'leave' | null>(null)
  const [warned, setWarned] = useState(false)
  const { session, phase, settings, record, deal, draw } = state
  const language = settings.language ?? pickLanguage(navigator.languages)
  const t = texts[language]
  const number = (n: number) => n.toLocaleString(language)
  const close = () => setOpen(null)

  const newGame = () => {
    if (phase !== 'won' && session.at > 0) setOpen('leave')
    else game.newDeal()
  }

  useEffect(() => void (document.documentElement.lang = language), [language])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (open || e.altKey) return
      const key = e.key.toLowerCase()
      const command = e.ctrlKey || e.metaKey
      let act: (() => void) | undefined
      if (command && key === 'z') act = () => (e.shiftKey ? game.redo() : game.undo())
      else if (command && key === 'y') act = () => game.redo()
      else if (command || e.repeat) return
      else if (key === ' ' && !(e.target instanceof HTMLButtonElement)) act = () => void game.draw()
      else if (key === 'f') act = () => game.finish()
      else if (key === 'n') act = newGame
      if (!act) return
      e.preventDefault()
      act()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  return (
    <div className="rays flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-gold/40 bg-night/60 px-4">
        <h1 className="mr-auto truncate pt-1 font-title text-xl text-gold sm:text-2xl">Liberty Solitaire</h1>
        <p className="hidden pt-1 md:block">{t.thisDeal}: <b className="font-title font-normal text-gold">{number(pointsFor(draw))}</b></p>
        <Score value={scoreOf(record.wins)} label={t.score} language={language} testId="score" />
        <button className="button px-3!" aria-label={t.menu} onClick={() => setOpen('menu')}>
          <svg viewBox="0 0 24 24" className="-mt-1 size-6" aria-hidden="true"><path d="M2 5h20M5 12h14M8 19h8" stroke="currentColor" strokeWidth="2.5" /></svg>
        </button>
      </header>

      <Table game={game} state={state} t={t} />

      <footer className="grid h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-4" onMouseDown={keepFocus}>
        <div className="flex gap-2">
          <button className="button px-3! sm:px-4.5!" disabled={phase === 'won' || !canUndo(session)} onClick={() => game.undo()}>{t.undo}</button>
          <button className="button px-3! max-sm:hidden" disabled={phase !== 'playing' || !canRedo(session)} onClick={() => game.redo()}>{t.redo}</button>
        </div>
        {(state.offer || phase === 'resolving') ? (
          <button className="button chosen text-lg" onClick={() => game.finish()}>{t.finish}</button>
        ) : <span />}
        <button className="button justify-self-end px-3! sm:px-4.5!" onClick={newGame}>{t.newGame}</button>
      </footer>

      {state.cannotSave && !warned && (
        <div className="framed fixed inset-x-4 bottom-20 z-3000 mx-auto flex max-w-lg items-center gap-4 p-6" role="alert">
          <p className="flex-1">{t.cannotSave}</p>
          <button className="button" onClick={() => setWarned(true)}>{t.close}</button>
        </div>
      )}

      {phase === 'won' && <Win game={game} state={state} t={t} language={language} />}

      {open === 'leave' && (
        <Dialog title={t.leaveTitle} onClose={close}>
          <p className="mb-6">{t.leaveText}</p>
          <div className="flex flex-wrap gap-3">
            <button className="button chosen" onClick={() => { close(); game.newDeal() }}>{t.newGame}</button>
            <button className="button" onClick={close}>{t.leaveNo}</button>
          </div>
        </Dialog>
      )}

      {open === 'menu' && (
        <Dialog title={t.menu} onClose={close}>
          <h3 className="mb-2 font-semibold">{t.nextDeal}</h3>
          <div className="mb-6 grid grid-cols-2 gap-2">
            {([1, 3] as Draw[]).map((d) => (
              <button key={d} className={`button py-2 ${settings.draw === d ? 'chosen' : ''}`} aria-pressed={settings.draw === d} onClick={() => game.change({ draw: d })}>
                {d === 1 ? t.drawOne : t.drawThree}
                <span className="block text-sm font-normal">{say(t.points, { points: number(pointsFor(d)) })}</span>
              </button>
            ))}
          </div>
          <label className="mb-2 block font-semibold" htmlFor="language">{t.language}</label>
          <select
            id="language"
            className="button mb-6 w-full"
            value={settings.language ?? ''}
            onChange={(e) => game.change({ language: LANGUAGES.find((l) => l === e.target.value) ?? null })}
          >
            <option value="">{t.system}</option>
            {LANGUAGES.map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}
          </select>
          <h3 className="mb-1 font-semibold">{t.statistics}</h3>
          <p>{t.played}: {number(record.played)} · {t.won}: {number(record.won)}</p>
          <p className="mb-6">{say(t.dealNumber, { deal: String(deal) })}</p>
          <button className="button w-full" onClick={close}>{t.close}</button>
        </Dialog>
      )}
    </div>
  )
}
