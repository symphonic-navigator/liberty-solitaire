import { useState } from 'react'
import { LEVELS } from '../deals/list'
import { KINDS, kindOf } from '../games'
import type { GameId } from '../games/kind'
import { say } from '../languages'
import { modeName, timeText } from '../names'
import { solvableOf } from '../record'
import { linesOf, numbersOf, solvablePlayedOf, type Numbers } from '../statistics'
import { Choice } from './Choice'
import type { PageProps } from './Menu'
import { VegasStatistics } from './VegasStatistics'

export function Statistics({ game, state, t, number, language }: PageProps) {
  const [tab, setTab] = useState<GameId | 'all'>(state.game)
  const [modes, setModes] = useState<Partial<Record<GameId, number>>>({ [state.game]: state.mode })
  const [asks, setAsks] = useState(false)

  const kinds = tab === 'all' ? KINDS : [kindOf(tab)]
  const records = kinds.map((kind) => ({ kind, record: game.recordOf(kind.id) }))
  const one = records[0]!
  const mode = modes[one.kind.id] ?? one.kind.modes[0]!
  const columns = tab === 'all'
    ? records.map(({ kind, record }) => ({ name: kind.name, numbers: numbersOf(linesOf(record)) }))
    : LEVELS.map((level) => ({ name: t.levels[level], numbers: numbersOf(linesOf(one.record, mode, level)) }))

  // On an upright phone the names of five games stand on end.
  const crowded = columns.length > 3

  const orNone = (value: number | null, write: (n: number) => string) => (value === null ? '–' : write(value))
  const rows: [string, (n: Numbers) => string][] = [
    [t.played, (n) => number(n.played)],
    [t.won, (n) => number(n.won)],
    [t.impossible, (n) => number(n.impossible)],
    [t.winRate, (n) => orNone(n.rate, (rate) => rate.toLocaleString(language, { style: 'percent' }))],
    [t.bestTime, (n) => orNone(n.bestTime, timeText)],
    [t.fewestMoves, (n) => orNone(n.fewestMoves, number)],
    [t.winsInRow, (n) => number(n.row)],
  ]
  const sum = (of: (one: (typeof records)[number]) => number) => records.reduce((all, one) => all + of(one), 0)
  const old = { played: sum(({ record }) => record.played), won: sum(({ record }) => record.won) }
  const solvable = records.map(({ kind, record }) => solvableOf(kind, record.wins.filter((win) => win.at >= record.since)))
  const solvablePlayed = sum(({ record }) => solvablePlayedOf(record))
  const solvableWon = solvable.reduce((all, one) => all + one.won, 0)
  const done = kinds.reduce((all, { id }) => all + (state.marks[id]?.length ?? 0), 0)
  const isEmpty = !old.played && !old.won && !solvablePlayed && !solvableWon && records.every(({ record }) => !record.lines.length)

  if (asks) {
    return (
      <div role="group" aria-label={t.resetTitle}>
        <h3 className="mb-2 font-semibold">{t.resetTitle}</h3>
        <p className="mb-5">{say(t.resetText, { game: one.kind.name })}</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="button px-1! text-base/tight" onClick={() => { game.countAnew(one.kind.id); setAsks(false) }}>{t.reset}</button>
          <button className="button chosen px-1!" autoFocus onClick={() => setAsks(false)}>{t.resetNo}</button>
        </div>
      </div>
    )
  }
  return (
    <>
      <Choice<GameId | 'all'> name={t.game} across={4} value={tab} onChoose={setTab}
        options={[...KINDS.map(({ id, name }) => ({ value: id, text: name })), { value: 'all', text: t.allGames }]} />
      {tab !== 'all' && one.kind.modes.length > 1 && (
        <Choice name={t.statistics} value={mode} onChoose={(mode) => setModes({ ...modes, [tab]: mode })}
          options={one.kind.modes.map((mode) => ({ value: mode, text: modeName(t, one.kind, mode) }))} />
      )}
      <table className="my-4 w-full border-collapse tabular-nums" data-testid="numbers">
        <thead>
          <tr><td />{columns.map(({ name }) => <th key={name} scope="col" className="pb-1 pl-2 text-right align-bottom text-base font-semibold text-gold">{crowded ? <span className="inline-block max-sm:rotate-180 max-sm:[writing-mode:vertical-rl]">{name}</span> : name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([name, write]) => (
            <tr key={name} className="border-t border-gold/30">
              <th scope="row" className="py-1.5 text-left text-base/tight font-normal">{name}</th>
              {columns.map((column) => <td key={column.name} className="py-1.5 pl-2 text-right">{write(column.numbers)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {isEmpty && !(tab === 'klondike' && state.vegasGames.length) && <p className="mb-3 text-center">{t.noGames}</p>}
      {(solvablePlayed > 0 || solvableWon > 0) && (
        <p className="mb-2 text-base/snug">{t.solvableOnly}: {t.played}: {number(solvablePlayed)} · {t.won}: {number(solvableWon)} · {say(t.worth, { points: say(t.points, { points: number(solvable.reduce((all, one) => all + one.worth, 0)) }) })}</p>
      )}
      {done > 0 && <p className="mb-2 text-base/snug">{say(t.challenges.number, { n: number(done) })}</p>}
      {(old.played > 0 || old.won > 0) && <p className="mb-2 text-base/snug">{say(t.before, { played: number(old.played), won: number(old.won) })}</p>}
      {tab !== 'all' && !isEmpty && <button className="button mt-3 w-full" onClick={() => setAsks(true)}>{t.reset}</button>}
      {tab === 'klondike' && <VegasStatistics game={game} state={state} t={t} number={number} language={language} />}
    </>
  )
}
