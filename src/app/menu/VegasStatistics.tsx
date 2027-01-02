import { useState } from 'react'
import { kindOf } from '../games'
import { modeName } from '../names'
import { dollars } from '../Score'
import { vegasNumbers } from '../vegas'
import type { PageProps } from './Menu'

type Numbers = NonNullable<ReturnType<typeof vegasNumbers>>

/** The games of Vegas that have ended. Nothing at all before the first one. */
export function VegasStatistics({ game, state, t, number, language }: Pick<PageProps, 'game' | 'state' | 't' | 'number' | 'language'>) {
  const [asks, setAsks] = useState(false)
  const { vegasGames } = state
  if (!vegasGames.length) return null
  const kind = kindOf('klondike')
  const columns = [
    ...kind.modes.map((mode) => ({ name: modeName(t, kind, mode), numbers: vegasNumbers(vegasGames.filter((one) => one.mode === mode)) })),
    { name: t.allGames, numbers: vegasNumbers(vegasGames) },
  ]
  const rows: [string, (n: Numbers) => string][] = [
    [t.played, (n) => number(n.played)],
    [t.vegas.balance, (n) => dollars(n.balance, language)],
    [t.vegas.best, (n) => dollars(n.best, language)],
    [t.vegas.average, (n) => n.average.toLocaleString(language, { maximumFractionDigits: 1 })],
    [t.vegas.allHome, (n) => number(n.allHome)],
  ]
  return (
    <section className="mt-6" aria-label={t.vegas.name}>
      <h3 className="font-title text-xl text-gold">{t.vegas.name}</h3>
      <table className="my-2 w-full border-collapse tabular-nums" data-testid="vegas-numbers">
        <thead>
          <tr><td />{columns.map(({ name }) => <th key={name} scope="col" className="pb-1 pl-2 text-right text-base font-semibold text-gold">{name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([name, write]) => (
            <tr key={name} className="border-t border-gold/30">
              <th scope="row" className="py-1.5 text-left text-base/tight font-normal">{name}</th>
              {columns.map((column) => <td key={column.name} className="py-1.5 pl-2 text-right whitespace-nowrap">{column.numbers ? write(column.numbers) : '–'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {asks ? (
        <div role="group" aria-label={t.vegas.reset}>
          <p className="my-3">{t.vegas.resetText}</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="button px-1! text-base/tight" onClick={() => { game.resetVegas(); setAsks(false) }}>{t.vegas.reset}</button>
            <button className="button chosen px-1!" autoFocus onClick={() => setAsks(false)}>{t.resetNo}</button>
          </div>
        </div>
      ) : <button className="button mt-3 w-full" onClick={() => setAsks(true)}>{t.vegas.reset}</button>}
    </section>
  )
}
