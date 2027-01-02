import { useEffect, useRef } from 'react'
import { artDecoBack, PALETTE, sign } from '../art/art-deco/cards'
import { HOUSES } from '../rules/klondike/rules'
import type { Texts } from './languages'
import { Key, type Shown } from './Key'
import { calm } from './motion'
import type { Sounds } from './sound/player'

export type DoorState = 'closed' | 'opening' | 'open' | 'closing'

const GOLD = PALETTE.back.win
const torch = artDecoBack().glow
const SLIDE = 'cubic-bezier(0.65, 0, 0.25, 1)'
const NEEDLE = 650
const OPEN = 1100
const CLOSE = 750

/** Both doors are one drawing; each shows its half. */
function DoorArt() {
  const beams = Array.from({ length: 28 }, (_, i) => {
    const at = (a: number) => `${800 + 1300 * Math.cos(a)} ${530 + 1300 * Math.sin(a)}`
    return `M800 530L${at((i * Math.PI) / 14)}L${at(((i + 0.5) * Math.PI) / 14)}z`
  }).join('')
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="block h-full w-screen" aria-hidden="true">
      <path d="M0 0h1600v900H0z" fill="#5B1732" />
      <path d={beams} fill="#701F3F" />
      <g fill="none" stroke={GOLD}>
        {[0, 800, 1600].flatMap((x) => [317, 360, 403].map((r) => <circle key={`${x} ${r}`} cx={x} cy="1000" r={r} strokeWidth="3" />))}
        {[0, 800].map((x) => (
          <g key={x}>
            <rect x={x + 16} y="16" width="768" height="868" strokeWidth="4" />
            <rect x={x + 28} y="28" width="744" height="844" strokeWidth="1.5" />
          </g>
        ))}
      </g>
      {HOUSES.map((house, i) => {
        const [x, y] = [[190, 400], [460, 300], [1140, 300], [1410, 400]][i]!
        return (
          <g key={house}>
            <circle cx={x} cy={y} r="92" fill="#2A0A17" stroke={GOLD} strokeWidth="3" />
            <path d={sign(house, x!, y!, 62)} fill={PALETTE[house].win} />
          </g>
        )
      })}
      <circle cx="800" cy="450" r="184" fill="none" stroke={GOLD} strokeWidth="2" />
      <circle cx="800" cy="450" r="168" fill="#2A0A17" stroke={GOLD} strokeWidth="5" />
      <path d={torch} fill={GOLD} transform="translate(510 15) scale(2.9)" />
      <path d="M798 0h4v900h-4z" fill="#1B0810" />
    </svg>
  )
}

function Dial() {
  const angle = (i: number) => Math.PI * (1 + (i + 0.5) / 4)
  return (
    <svg viewBox="-140 -140 280 155" className="h-full" aria-hidden="true">
      <path d="M-130 0a130 130 0 0 1 260 0M-84 0a84 84 0 0 1 168 0" fill="none" stroke={GOLD} strokeWidth="3" />
      {HOUSES.map((house, i) => (
        <path key={house} d={sign(house, 107 * Math.cos(angle(i)), 107 * Math.sin(angle(i)), 16)} fill={PALETTE[house].win} />
      ))}
      <path data-needle d="M0 0V-80" stroke="#F6E3C4" strokeWidth="6" transform="rotate(-67)" />
      <circle r="14" fill={GOLD} />
    </svg>
  )
}

interface Props {
  state: DoorState
  t: Texts
  sounds: Sounds
  symbols: Shown
  /** Another window plays. */
  elsewhere: boolean
  /** What a link brought along. */
  invited: string
  onEnter: () => void
  /** The doors have arrived where their state leads. */
  onArrive: () => void
}

export function Doors({ state, t, sounds, symbols, elsewhere, invited, onEnter, onArrive }: Props) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (state !== 'opening' && state !== 'closing') return
    if (calm()) {
      if (state === 'opening') sounds.play([{ sound: 'bell' }])
      return onArrive()
    }
    sounds.play(state === 'opening' ? [{ sound: 'bell', at: NEEDLE / 1000 }, { sound: 'doors-open', at: NEEDLE / 1000 }] : [{ sound: 'doors-close' }])
    const part = (name: string) => box.current!.querySelector(`[data-part=${name}]`)!
    const opening = state === 'opening'
    const how = { duration: opening ? OPEN : CLOSE, delay: opening ? NEEDLE : 0, easing: SLIDE, fill: 'both' as const }
    const slide = (name: string, away: string) => {
      const frames = [{ transform: 'none' }, { transform: away }]
      return part(name).animate(opening ? frames : frames.toReversed(), how)
    }
    const moves = [slide('left', 'translateX(-101%)'), slide('right', 'translateX(101%)'), slide('lintel', 'translateY(-101%)')]
    if (opening) {
      moves.push(box.current!.querySelector('[data-needle]')!.animate(
        [{ transform: 'rotate(-67deg)' }, { transform: 'rotate(67deg)' }],
        { duration: NEEDLE, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' },
      ))
    }
    let current = true
    void moves[0]!.finished.then(() => current && onArrive()).catch(() => {})
    return () => {
      current = false
      for (const move of moves) move.cancel()
    }
  }, [state])

  if (state === 'open') return null
  return (
    <div
      ref={box}
      // The table takes input while the doors still open.
      className={`fixed inset-0 z-4000 overflow-hidden ${state === 'opening' ? 'pointer-events-none' : ''}`}
      data-testid="doors"
    >
      <div data-part="left" className="absolute inset-y-0 left-0 w-1/2 overflow-hidden"><DoorArt /></div>
      <div data-part="right" className="absolute inset-y-0 right-0 w-1/2 overflow-hidden"><div className="-ml-[50vw] h-full"><DoorArt /></div></div>
      <div data-part="lintel" className="absolute inset-x-0 top-0 box-content grid h-[min(18vh,21vw)] pt-[env(safe-area-inset-top)] grid-cols-[1fr_auto_1fr] items-center gap-3 border-b-6 border-double border-gold bg-[#1b0810] px-2">
        <p className="text-right font-title text-[clamp(1.2rem,5vw,3.6rem)] text-gold">Liberty</p>
        <div className="h-[min(16vh,18vw)] pt-2"><Dial /></div>
        <p className="font-title text-[clamp(1.2rem,5vw,3.6rem)] text-gold">Solitaire</p>
      </div>
      {state === 'closed' && invited && <p className="absolute inset-x-4 bottom-[max(22vh,calc(11vh+4.5rem))] mx-auto w-fit border border-gold bg-night px-5 pt-2.5 pb-1.5 text-center text-lg text-gold">{invited}</p>}
      {elsewhere && <p className="absolute inset-x-4 bottom-[3vh] mx-auto max-w-lg bg-night px-4 py-2 text-center" role="status">{t.elsewhere}</p>}
      {state === 'closed' && (
        <button className="button chosen absolute! bottom-[11vh] left-1/2 min-w-52 -translate-x-1/2 py-3! font-title! text-2xl font-normal!" autoFocus onClick={onEnter}>
          {t.enter}<Key shown={symbols} command="press" />
        </button>
      )}
    </div>
  )
}
