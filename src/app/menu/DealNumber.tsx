import { useState } from 'react'
import { codeOf, readCode } from '../codes'
import { CopyButton } from '../CopyButton'
import { kindOf } from '../games'
import { say } from '../languages'
import { shareText } from '../names'
import type { PageProps } from './Menu'

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']

export function DealNumber({ state, t, symbols, onPlay }: PageProps) {
  const [text, setText] = useState('')
  const [isBad, setIsBad] = useState(false)
  const { game, mode, deal, settings } = state
  const write = (next: string) => { setText(next); setIsBad(false) }
  const play = () => {
    const code = readCode(text, { game, mode: settings.mode })
    if (code) onPlay(code)
    else setIsBad(true)
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); play() }}>
      {!state.lesson && (
        <>
          <p className="mb-2">{say(t.onTable, { code: codeOf({ game, mode, deal }) })}</p>
          <CopyButton t={t} label={t.share} text={() => shareText(t, state)} className="w-full" />
        </>
      )}
      <label className="mt-6 mb-1 block font-semibold" htmlFor="deal-code">{t.dealAsk}</label>
      <input
        id="deal-code" className="field" type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go"
        placeholder={`${kindOf(game).codes[settings.mode]}-20417`} value={text} onChange={(e) => write(e.target.value)}
        aria-invalid={isBad} aria-describedby="deal-note"
      />
      {/* A controller has no letters. A number alone means the game and options chosen right now. */}
      {symbols && symbols !== 'keys' && (
        <div className="mt-2 grid grid-cols-6 gap-1">
          {DIGITS.map((digit) => <button key={digit} type="button" className="button px-0!" onClick={() => write(text + digit)}>{digit}</button>)}
          <button type="button" className="button col-span-2 px-0!" aria-label="⌫" onClick={() => write(text.slice(0, -1))}>⌫</button>
        </div>
      )}
      <p id="deal-note" className={`my-2 text-base/snug ${isBad ? 'text-gold' : ''}`} role={isBad ? 'alert' : undefined}>
        {isBad ? say(t.badCode, { code: 'K3-20417' }) : t.dealNote}
      </p>
      <button type="submit" className="button chosen w-full">{t.playDeal}</button>
    </form>
  )
}
