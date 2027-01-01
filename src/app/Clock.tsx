import { useEffect, useState } from 'react'
import type { Game } from './game'
import { say, type Texts } from './languages'
import { timeText } from './names'

/** Time and moves of the game on the table. Only this small line is drawn anew each second. */
export function Clock({ game, t, className }: { game: Game; t: Texts; className: string }) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => redraw((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  return <span className={`tabular-nums ${className}`} data-testid="clock">{game.time !== null && `${timeText(game.time)} · `}{say(t.moves, { n: game.state.session.at })}</span>
}
