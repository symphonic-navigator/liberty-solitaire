import type { CSSProperties } from 'react'
import type { Texts } from './languages'

/** Where it stands in the header of a phone: at the far left upright, at the lower end of the bar on its side. */
const IN_BAR = 'upright:in-[header]:mr-auto sideways:in-[header]:mt-auto'

/** Digits that roll like an old counter. Anything else, such as a dollar sign, stands still. */
function Counter({ text }: { text: string }) {
  return (
    <span className="flex gap-0.5 sideways:in-[header]:gap-0 sideways:in-[header]:[zoom:calc(0.52*var(--fit))]" style={{ '--fit': Math.min(1, 6 / text.length) } as CSSProperties} aria-hidden="true">
      {[...text].map((sign, i) => (/\d/.test(sign) ? (
        <span key={i - text.length} className="h-8 w-6 overflow-hidden bg-night font-title text-2xl/8 text-gold">
          <span
            className="block text-center transition-transform duration-1000 ease-[cubic-bezier(.3,0,.1,1)] motion-reduce:transition-none"
            style={{ transform: `translateY(${-32 * Number(sign)}px)`, transitionDelay: `${(text.length - i) * 60}ms` }}
          >
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <span key={n} className="block h-8">{n}</span>)}
          </span>
        </span>
      ) : (
        <span key={`${i - text.length} ${sign}`} className="h-8 font-title text-2xl/8 text-gold">{sign}</span>
      )))}
    </span>
  )
}

export function Score({ value, label, language, testId }: { value: number; label: string; language: string; testId?: string }) {
  return (
    <div className={`flex items-center gap-2 ${IN_BAR}`} role="status" aria-label={`${label}: ${value.toLocaleString(language)}`} data-testid={testId} data-value={value}>
      <span className="hidden pt-1 sm:inline sideways:in-[header]:hidden" aria-hidden="true">{label}</span>
      <Counter text={String(value).padStart(6, '0')} />
    </div>
  )
}

/** Dollars, in the way of each language. `signed`: a plus too, for what was won. */
export const dollars = (value: number, language: string, signed = true) =>
  value.toLocaleString(language, {
    style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0, signDisplay: signed ? 'exceptZero' : 'auto',
  })

/** In Vegas: what this game has brought so far, and all games together. */
export function Cash({ game, balance, t, language }: { game: number | null; balance: number; t: Texts; language: string }) {
  const sums = [...(game === null ? [] : [{ name: 'cash', label: t.vegas.thisGame, value: game }]), { name: 'balance', label: t.vegas.balance, value: balance }]
  return sums.map(({ name, label, value }) => (
    <div key={name} className={`items-center gap-2 ${name === 'cash' ? 'hidden xl:flex whitespace-nowrap sideways:hidden!' : `flex ${IN_BAR}`}`} role="status" aria-label={`${label}: ${dollars(value, language)}`} data-testid={name} data-value={value}>
      <span className="hidden pt-1 sm:inline sideways:in-[header]:hidden" aria-hidden="true">{label}</span>
      <Counter text={dollars(value, language)} />
    </div>
  ))
}
