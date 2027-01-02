import { useRef, useState } from 'react'
import { CopyButton } from '../CopyButton'
import { say } from '../languages'
import { readProgress, summaryOf, writeProgress } from '../progress'
import type { PageProps } from './Menu'

const day = (at: number) => {
  const date = new Date(at)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export function KeepProgress({ game, t, language, number }: PageProps) {
  const [text, setText] = useState('')
  const [loaded, setLoaded] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const held = text.trim() ? readProgress(text) : null
  const write = (next: string) => { setText(next); setLoaded(false) }

  const save = () => {
    const progress = game.progress()
    const url = URL.createObjectURL(new Blob([writeProgress(progress)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `liberty-solitaire-${day(progress.savedAt)}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  const sum = held && typeof held === 'object' ? summaryOf(held) : null
  return (
    <>
      <p className="mb-4 text-base/snug">{t.progressText}</p>
      <div className="flex flex-wrap gap-2">
        <button className="button flex-1 px-1!" onClick={save}>{t.saveFile}</button>
        <CopyButton t={t} label={t.copyText} text={() => writeProgress(game.progress())} className="flex-1 px-1!" />
      </div>
      <input
        ref={file} type="file" accept=".json,application/json,text/plain" hidden
        onChange={(e) => {
          const [chosen] = e.target.files ?? []
          void chosen?.text().then(write, () => write('?'))
          e.target.value = ''
        }}
      />
      <button className="button mt-6 w-full" onClick={() => file.current!.click()}>{t.openFile}</button>
      <label className="mt-3 block" htmlFor="progress-text">{t.pasteText}</label>
      <textarea id="progress-text" className="field mt-1" rows={2} spellCheck={false} value={text} onChange={(e) => write(e.target.value)} />
      <div aria-live="polite" className="mt-3">
        {loaded && <p className="text-gold">{t.loaded}</p>}
        {held === 'bad' && <p className="text-gold">{t.badFile}</p>}
        {held === 'newer' && <p className="text-gold">{t.newerFile}</p>}
        {sum && typeof held === 'object' && (
          <>
            <p className="text-gold">{say(t.holds, { games: number(sum.games), points: say(t.points, { points: number(sum.score) }), date: new Date(held!.savedAt).toLocaleDateString(language, { dateStyle: 'long' }) })}</p>
            <p className="mb-3 text-base/snug">{t.loadNote}</p>
            <button className="button chosen w-full" onClick={() => { game.addProgress(held!); setText(''); setLoaded(true) }}>{t.load}</button>
          </>
        )}
      </div>
    </>
  )
}
