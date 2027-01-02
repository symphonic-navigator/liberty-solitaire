import { useEffect, useRef, useState } from 'react'
import type { Texts } from './languages'

/** Some pages around the game forbid the one way, some the other. */
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // The way from before there was a clipboard for pages. It needs a field inside the dialog, if there is one.
    const field = document.createElement('textarea')
    field.value = text
    field.style.cssText = 'position:fixed;opacity:0'
    const before = document.activeElement as HTMLElement | null
    ;(document.querySelector('dialog[open]') ?? document.body).append(field)
    field.select()
    let done = false
    try {
      done = document.execCommand('copy')
    } catch {
      // Then by hand.
    }
    field.remove()
    before?.focus()
    return done
  }
}

interface Props { t: Texts; label: string; text: () => string; className?: string }

/** Copies, and says so. Where that is forbidden, it shows the text to be copied by hand. */
export function CopyButton({ t, label, text, className = '' }: Props) {
  const [copied, setCopied] = useState(false)
  const [byHand, setByHand] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2500)
    return () => clearTimeout(timer)
  }, [copied])
  useEffect(() => field.current?.select(), [byHand])
  const press = async () => {
    const wanted = text()
    if (await copy(wanted)) setCopied(true)
    else setByHand(wanted)
  }
  return (
    <>
      <button type="button" className={`button ${className}`} onClick={() => void press()}><span aria-live="polite">{copied ? t.copied : label}</span></button>
      {byHand && (
        <label className="mt-3 block w-full text-left text-base/snug">{t.copyByHand}
          <textarea ref={field} readOnly rows={4} className="field mt-1" value={byHand} />
        </label>
      )}
    </>
  )
}
