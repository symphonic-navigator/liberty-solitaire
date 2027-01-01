import type { ReactNode } from 'react'
import type { Command, Symbols } from './controllers'

/** Whose symbols are on the screen. With a mouse there are none. */
export type Shown = Symbols | 'keys' | null
type Shows = Extract<Command, 'press' | 'back' | 'draw' | 'hint' | 'undo' | 'redo' | 'menu' | 'finish'> | 'new' | 'music'

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4 }
const icon = (children: ReactNode) => <svg viewBox="0 0 24 24" className="size-[1.1em]" {...line}>{children}</svg>
const MENU = icon(<path d="M4 7h16M4 12h16M4 17h16" />)
const VIEW = icon(<path d="M4 4h11v9H4zM9 13v6h11v-9h-5" />)
/** The PlayStation's two small buttons: three lines, and rays. */
const CREATE = icon(<path d="M12 11v9M7 13l-4-6M17 13l4-6" />)

const SYMBOLS: Record<Exclude<Shown, null>, Partial<Record<Shows, ReactNode>>> = {
  xbox: { press: 'A', back: 'B', draw: 'X', hint: 'Y', undo: 'LB', redo: 'RB', menu: MENU, finish: VIEW },
  playstation: {
    press: icon(<path d="M5 5l14 14M19 5L5 19" />), back: icon(<circle cx="12" cy="12" r="8" />), draw: icon(<path d="M5 5h14v14H5z" />),
    hint: icon(<path d="M12 4l9 15H3z" />), undo: 'L1', redo: 'R1', menu: MENU, finish: CREATE,
  },
  nintendo: { press: 'B', back: 'A', draw: 'Y', hint: 'X', undo: 'L', redo: 'R', menu: '+', finish: '−' },
  keys: { press: 'Enter', back: 'Esc', draw: '␣', hint: 'H', undo: 'Ctrl Z', redo: 'Ctrl ⇧ Z', menu: 'Esc', finish: 'F', new: 'N', music: 'M' },
}

/** The button or key that does this. Only for the eye: screen readers hear the button's own name. */
export function Key({ shown, command }: { shown: Shown; command: Shows }) {
  const symbol = shown && SYMBOLS[shown][command]
  if (!symbol) return null
  const round = shown !== 'keys' && !(typeof symbol === 'string' && symbol.length > 1)
  return <kbd className={`key ${round ? 'rounded-full' : 'rounded-[5px]'}`} aria-hidden="true">{symbol}</kbd>
}
