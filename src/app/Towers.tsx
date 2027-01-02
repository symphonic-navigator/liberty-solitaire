import { memo } from 'react'
import { PALETTE, towerArt, type TowerPart } from '../art/art-deco/cards'

interface Props {
  /** From the ground up, each with the floors of its card. */
  parts: readonly TowerPart[]
  size: { width: number; height: number }
  place: { x: number; y: number }
  /** It lifts off at once, and this tells when it is gone. */
  onGone?: () => void
}

/** A tower of 13 floors where cards were cleared. Nobody has to wait for it, and no click gets caught in it. */
export const Tower = memo(({ parts, size, place, onGone }: Props) => {
  const top = PALETTE[parts.at(-1)!.house]
  return (
    <div
      className={`tower ${onGone ? 'lifts' : ''}`}
      style={{ ...size, left: place.x, top: place.y }}
      aria-hidden="true"
      data-testid="tower"
      onAnimationEnd={(e) => e.target === e.currentTarget && onGone?.()}
    >
      <svg viewBox="0 0 200 300">
        {onGone && <path className="fire" d="M72 288L64 340L80 326L88 372L100 340L112 372L120 326L136 340L128 288z" fill={top.win} />}
        {towerArt(parts).map((art, i) => (
          <g key={i} className={i ? 'upper' : ''}>
            <path d={art.body} fill={art.dark} stroke={art.tone} strokeWidth="1.5" />
            <path d={art.shade} fill={art.side} />
            <path d={art.glow} fill={art.win} />
            <path d={art.fine} fill="none" stroke={art.win} strokeWidth="2" />
          </g>
        ))}
      </svg>
    </div>
  )
}, (a, b) => a.place.x === b.place.x && a.place.y === b.place.y && a.size.width === b.size.width && JSON.stringify(a.parts) === JSON.stringify(b.parts))
