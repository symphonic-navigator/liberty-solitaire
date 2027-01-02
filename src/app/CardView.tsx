import { memo } from 'react'
import { artDeco, artDecoBack, type CardArt } from '../art/art-deco/cards'
import type { House } from '../engine/table'

function Drawing({ art }: { art: CardArt }) {
  const { text } = art
  return (
    <svg viewBox="0 0 200 300" aria-hidden="true">
      <path fill={art.ground} d="M0 0h200v300h-200z" />
      <g transform={art.picture < 1 ? `translate(${100 * (1 - art.picture)} ${300 * (1 - art.picture)}) scale(${art.picture})` : undefined}>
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
      </g>
      <path d={art.frame} fill="none" stroke={art.ink} strokeWidth="1.5" />
      <path d={art.edge} fill="none" stroke={art.family} strokeWidth="9" />
      <path d={art.band} fill={art.family} />
      <text x={text.x} y={text.y} fontSize={text.size} fontFamily="Limelight, Georgia, serif" fill={art.win} stroke={art.win} strokeWidth={text.stroke}>
        {art.label}
      </text>
      {art.count && (
        <text x={art.count.x} y={art.count.y} fontSize={art.count.size} fontFamily="Limelight, Georgia, serif" fill={art.win} stroke={art.win} strokeWidth="1">{art.count.text}</text>
      )}
      <path d={art.mark} fill={art.win} />
    </svg>
  )
}

export const Front = memo(({ house, value, header, numbers }: { house: House; value: number; header: number; numbers?: boolean }) => (
  <Drawing art={artDeco(house, value, value, header, numbers)} />
))
export const Back = memo(() => <Drawing art={artDecoBack()} />)
