/** Digits that roll like an old counter. */
export function Score({ value, label, language, testId }: { value: number; label: string; language: string; testId?: string }) {
  const digits = String(value).padStart(6, '0')
  return (
    <div className="flex items-center gap-2" role="status" aria-label={`${label}: ${value.toLocaleString(language)}`} data-testid={testId} data-value={value}>
      <span className="hidden pt-1 sm:inline" aria-hidden="true">{label}</span>
      <span className="flex gap-0.5" aria-hidden="true">
        {[...digits].map((digit, i) => (
          <span key={i - digits.length} className="h-8 w-6 overflow-hidden bg-night font-title text-2xl/8 text-gold">
            <span
              className="block text-center transition-transform duration-1000 ease-[cubic-bezier(.3,0,.1,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(${-32 * Number(digit)}px)`, transitionDelay: `${(digits.length - i) * 60}ms` }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <span key={n} className="block h-8">{n}</span>)}
            </span>
          </span>
        ))}
      </span>
    </div>
  )
}
