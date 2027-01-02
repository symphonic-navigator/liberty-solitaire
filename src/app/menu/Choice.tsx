interface Props<T> {
  title?: string
  /** What the group is called where no title is shown. */
  name: string
  options: readonly { readonly value: T; readonly text: string; readonly note?: string }[]
  value: T
  onChoose: (value: T) => void
  /** How many stand side by side. */
  across?: 2 | 3 | 4
}

/** A row of buttons of which one is chosen. */
export function Choice<T extends string | number | boolean | null>({ title, name, options, value, onChoose, across = 2 }: Props<T>) {
  const columns = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[across]
  return (
    <>
      {title && <h3 className="mt-5 mb-2 font-semibold">{title}</h3>}
      <div className={`mb-2 grid gap-2 ${columns}`} role="group" aria-label={name}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            className={`button px-1! text-base/tight ${across > 2 ? 'upright:text-sm/tight upright:tracking-tight' : ''} ${option.note ? 'py-2' : ''} ${option.value === value ? 'chosen' : ''}`}
            aria-pressed={option.value === value}
            onClick={() => onChoose(option.value)}
          >
            {option.text}
            {option.note && <span className="block text-sm font-normal">{option.note}</span>}
          </button>
        ))}
      </div>
    </>
  )
}
