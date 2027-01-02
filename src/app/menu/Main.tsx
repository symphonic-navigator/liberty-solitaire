import { canUndo } from '../../engine/session'
import { ANTE, passesOf, PAY } from '../../rules/klondike/vegas'
import { LEVELS, type Level } from '../deals/list'
import { KINDS, kindOf } from '../games'
import type { GameId } from '../games/kind'
import { modeName, oddsText } from '../names'
import { pointsFor } from '../record'
import { say } from '../languages'
import { dollars } from '../Score'
import { Choice } from './Choice'
import type { PageId, PageProps } from './Menu'

interface Props extends PageProps {
  onPage: (page: PageId) => void
  onNew: () => void
  onCalendar: () => void
  onChoose: (game: GameId) => void
}

/** What is needed most, and the way to everything else. */
export function Main({ game, state, t, number, language, pages, from, onClose, onPage, onNew, onCalendar, onChoose }: Props) {
  const { settings, session, phase } = state
  const kind = kindOf(state.game)
  const canStartOver = !state.lesson && phase === 'playing' && canUndo(session)
  return (
    <>
      <div className="mb-2 grid grid-cols-2 gap-2">
        <button className="button px-1!" onClick={onNew}>{state.challenge ? t.challenges.leave : t.newGame}</button>
        <button className="button px-1! text-base/tight" disabled={!canStartOver} onClick={() => { onClose(); game.startOver() }}>{t.startOver}</button>
      </div>
      <button className="button mb-2 w-full" onClick={onCalendar}>{t.challenges.title}</button>
      <Choice name={t.game} across={3} value={state.game} onChoose={onChoose} options={KINDS.map(({ id, name }) => ({ value: id, text: name }))} />
      <h3 className="mt-5 mb-2 font-semibold">{t.nextDeal}</h3>
      {kind.modes.length > 1 && (
        <Choice name={t.nextDeal} value={settings.mode} onChoose={(mode) => game.change({ mode })}
          options={kind.modes.map((mode) => ({ value: mode, text: modeName(t, kind, mode) }))} />
      )}
      {kind.id === 'klondike' && (
        <Choice name={t.vegas.scoring} value={settings.vegas} onChoose={(vegas) => game.change({ vegas })}
          options={[{ value: false, text: t.vegas.points }, { value: true, text: t.vegas.name }]} />
      )}
      {settings.vegas ? (
        <p className="mb-1 text-center text-gold" data-testid="stakes">
          {say(passesOf(settings.mode === 3 ? 3 : 1) === 1 ? t.vegas.once : t.vegas.thrice, { ante: dollars(ANTE, language, false), pay: dollars(PAY, language, false) })}
        </p>
      ) : (
        <>
          <Choice<Level> name={t.level} across={3} value={settings.level} onChoose={(level) => game.change({ level })}
            options={LEVELS.map((level) => ({ value: level, text: t.levels[level], note: settings.solvable ? t.noPoints : number(pointsFor(kind, settings.mode, level)) }))} />
          <p className="mb-1 text-center text-gold" data-testid="odds">{oddsText(t, kind, settings.mode, settings.level, settings.solvable)}</p>
          {kind.risky && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" className="size-6 shrink-0 accent-gold" checked={settings.solvable} onChange={(e) => game.change({ solvable: e.target.checked })} />
              <span>{t.solvableOnly}<span className="block text-sm">{t.solvableNote}</span></span>
            </label>
          )}
        </>
      )}
      <div className="mt-5 mb-2 grid grid-cols-2 gap-2">
        {pages.map(({ id, title }) => (
          <button key={id} className="button px-1! text-base/tight" data-page={id} data-focus={id === from || undefined} onClick={() => onPage(id)}>{title}</button>
        ))}
        {kind.lessons.length > 0 && <button className="button px-1! text-base/tight" onClick={() => { onClose(); game.teach() }}>{t.howTo}</button>}
      </div>
      <button className="button w-full" onClick={onClose}>{t.close}</button>
      <p className="mt-5 text-center text-base/relaxed">
        {t.musicBy}<br />
        <a className="text-gold underline underline-offset-4" href="https://github.com/symphonic-navigator/liberty-solitaire" target="_blank" rel="noopener">{t.source}</a>
      </p>
    </>
  )
}
