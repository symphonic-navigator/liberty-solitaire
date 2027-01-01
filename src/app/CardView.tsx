import { memo } from 'react'
import { artDeco, artDecoBack, type CardArt } from '../art/art-deco/cards'
import type { House } from '../engine/table'

function Drawing({ art }: { art: CardArt }) {
  return (
    <svg viewBox="0 0 200 300" aria-hidden="true">
      <path fill={art.ground} d="M0 0h200v300h-200z" />
      <path d={art.rays} fill={art.ray} />
      <path d={art.halo} fill={art.win} />
      <path d={art.rings} fill="none" stroke={art.ink} strokeWidth="1.5" />
      <path d={art.city} fill={art.side} opacity="0.45" />
      <path d={art.body} fill={art.dark} />
      <path d={art.shade} fill={art.side} />
      <path d={art.light} fill={art.win} />
      <path d={art.tones} fill={art.tone} />
      <path d={art.hair} fill={art.dark} />
      <path className="glow" d={art.glow} fill={art.win} />
      <path d={art.fine} fill="none" stroke={art.win} strokeWidth="1.5" />
      <path d={art.etch} fill="none" stroke={art.dark} strokeWidth="2" />
      <path d={art.frame} fill="none" stroke={art.ink} strokeWidth="1.5" />
      <path d={art.edge} fill="none" stroke={art.family} strokeWidth="9" />
      <path d={art.band} fill={art.family} />
      <text x="12" y="37" fontSize="40" fontFamily="Limelight, Georgia, serif" fill={art.win} stroke={art.win} strokeWidth="1.4">
        {art.label}
      </text>
      <path d={art.mark} fill={art.win} />
    </svg>
  )
}

export const Front = memo(({ house, value }: { house: House; value: number }) => <Drawing art={artDeco(house, value)} />)
export const Back = memo(() => <Drawing art={artDecoBack()} />)
